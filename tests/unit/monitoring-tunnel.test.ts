import { afterEach, describe, expect, it, vi } from "vitest";

import { readMonitoringConfig } from "@/lib/monitoring/config";
import {
  handleTunnelRequest,
  MAX_ENVELOPE_BYTES,
} from "@/server/monitoring/tunnel";

const HEX_DIGITS = "0123456789abcdef";
const KEY = HEX_DIGITS.repeat(2);
const DSN = `https://${KEY}@o12.ingest.us.sentry.io/4501`;
const config = readMonitoringConfig({
  dsn: DSN,
  environment: "production",
  release: undefined,
});
const UPSTREAM = `https://o12.ingest.us.sentry.io/api/4501/envelope/?sentry_key=${KEY}&sentry_version=7`;

function envelope(
  header: Record<string, unknown>,
  item = '{"type":"event"}\n{}',
): string {
  return `${JSON.stringify(header)}\n${item}`;
}

function tunnelRequest(
  body: BodyInit,
  headers: Record<string, string> = {},
): Request {
  const request = new Request("https://ai-market.test/api/monitoring", {
    method: "POST",
    body,
    headers,
  });
  if (!request.headers.has("content-length") && typeof body === "string") {
    request.headers.set(
      "content-length",
      String(new TextEncoder().encode(body).byteLength),
    );
  }
  return request;
}

/** A stand-in for Sentry that records what it was sent. */
function fakeSentry(response = new Response('{"id":"x"}', { status: 200 })) {
  return vi.fn<typeof fetch>(async () => response);
}

async function errorCode(response: Response): Promise<string> {
  const body: unknown = await response.json();
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "object" &&
    body.error !== null &&
    "code" in body.error &&
    "request_id" in body.error &&
    typeof body.error.request_id === "string" &&
    body.error.request_id.startsWith("req_") &&
    typeof body.error.code === "string"
  ) {
    return body.error.code;
  }
  throw new Error("not an API error response");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("handleTunnelRequest", () => {
  it("forwards our project's envelope to Sentry, and nothing of the visitor's request", async () => {
    const sentry = fakeSentry();
    const body = envelope({ dsn: DSN, event_id: "abc" });
    const response = await handleTunnelRequest(
      tunnelRequest(body, {
        cookie: "session=abc",
        "x-forwarded-for": "203.0.113.9",
        "user-agent": "Mozilla/5.0",
        referer: "https://ai-market.test/account",
      }),
      config,
      sentry,
    );

    expect(response.status).toBe(200);
    expect(sentry).toHaveBeenCalledTimes(1);
    const [url, init] = sentry.mock.calls[0] ?? [];
    expect(url).toBe(UPSTREAM);
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers)).toEqual(
      new Headers({ "content-type": "application/x-sentry-envelope" }),
    );
    const sent = init?.body;
    if (!(sent instanceof Uint8Array)) {
      throw new Error("the tunnel sent no bytes");
    }
    expect(new TextDecoder().decode(sent)).toBe(body);
  });

  it("accepts a DSN written differently that means the same project", async () => {
    const sentry = fakeSentry();
    const response = await handleTunnelRequest(
      tunnelRequest(envelope({ dsn: ` ${DSN} ` })),
      config,
      sentry,
    );
    expect(response.status).toBe(200);
  });

  it("passes Sentry's status and rate-limit headers back to the SDK", async () => {
    const sentry = fakeSentry(
      new Response(null, {
        status: 429,
        headers: {
          "retry-after": "60",
          "x-sentry-rate-limits": "60:error:organization",
          "set-cookie": "upstream=1",
        },
      }),
    );
    const response = await handleTunnelRequest(
      tunnelRequest(envelope({ dsn: DSN })),
      config,
      sentry,
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("x-sentry-rate-limits")).toBe(
      "60:error:organization",
    );
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("is not there when monitoring is off", async () => {
    const sentry = fakeSentry();
    const response = await handleTunnelRequest(
      tunnelRequest(envelope({ dsn: DSN })),
      null,
      sentry,
    );
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toBe("not_found");
    expect(sentry).not.toHaveBeenCalled();
  });

  it.each([
    ["another project", `https://${KEY}@o12.ingest.us.sentry.io/9999`],
    ["another key", `https://${"f".repeat(32)}@o12.ingest.us.sentry.io/4501`],
    ["another host", `https://${KEY}@attacker.example/4501`],
    ["plain http", `http://${KEY}@o12.ingest.us.sentry.io/4501`],
  ])("refuses an envelope for %s", async (_label, dsn) => {
    const sentry = fakeSentry();
    const response = await handleTunnelRequest(
      tunnelRequest(envelope({ dsn })),
      config,
      sentry,
    );
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("dsn_not_allowed");
    expect(sentry).not.toHaveBeenCalled();
  });

  it.each([
    ["no DSN", envelope({ event_id: "abc" })],
    ["a DSN that isn't a string", envelope({ dsn: 42 })],
    ["a header that isn't JSON", "not json\n{}"],
    ["a header that isn't an object", '"text"\n{}'],
    ["an empty body", ""],
  ])("refuses an envelope with %s", async (_label, body) => {
    const sentry = fakeSentry();
    const response = await handleTunnelRequest(
      tunnelRequest(body),
      config,
      sentry,
    );
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("invalid_envelope");
    expect(sentry).not.toHaveBeenCalled();
  });

  it("refuses an envelope larger than the limit by its Content-Length", async () => {
    const sentry = fakeSentry();
    const response = await handleTunnelRequest(
      tunnelRequest("x", { "content-length": String(MAX_ENVELOPE_BYTES + 1) }),
      config,
      sentry,
    );
    expect(response.status).toBe(413);
    expect(await errorCode(response)).toBe("envelope_too_large");
    expect(sentry).not.toHaveBeenCalled();
  });

  it("refuses a body larger than the limit even when Content-Length understates it", async () => {
    const sentry = fakeSentry();
    const body = envelope({ dsn: DSN }, "x".repeat(MAX_ENVELOPE_BYTES));
    const response = await handleTunnelRequest(
      tunnelRequest(body, { "content-length": "100" }),
      config,
      sentry,
    );
    expect(response.status).toBe(413);
    expect(sentry).not.toHaveBeenCalled();
  });

  it("answers 400 when the visitor leaves mid-upload", async () => {
    const sentry = fakeSentry();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new TypeError("terminated"));
      },
    });
    // Node.js needs `duplex` for a streamed body; the DOM types lack it.
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      body,
      duplex: "half",
      headers: { "content-length": "100" },
    };
    const request = new Request("https://ai-market.test/api/monitoring", init);
    const response = await handleTunnelRequest(request, config, sentry);
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("unreadable_body");
    expect(sentry).not.toHaveBeenCalled();
  });

  it("accepts an envelope of exactly the limit", async () => {
    const sentry = fakeSentry();
    const header = `${JSON.stringify({ dsn: DSN })}\n`;
    const body = header + "x".repeat(MAX_ENVELOPE_BYTES - header.length);
    const response = await handleTunnelRequest(
      tunnelRequest(body),
      config,
      sentry,
    );
    expect(response.status).toBe(200);
  });

  it.each([
    ["missing", undefined],
    ["not a number", "12abc"],
    ["negative", "-1"],
  ])("requires a Content-Length (%s)", async (_label, contentLength) => {
    const sentry = fakeSentry();
    const request = new Request("https://ai-market.test/api/monitoring", {
      method: "POST",
      body: envelope({ dsn: DSN }),
      headers:
        contentLength === undefined ? {} : { "content-length": contentLength },
    });
    const response = await handleTunnelRequest(request, config, sentry);
    expect(response.status).toBe(411);
    expect(await errorCode(response)).toBe("length_required");
    expect(sentry).not.toHaveBeenCalled();
  });

  it("answers 502 and logs, without the envelope, when Sentry can't be reached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const sentry = vi.fn<typeof fetch>(async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });
    const response = await handleTunnelRequest(
      tunnelRequest(
        envelope(
          { dsn: DSN },
          '{"type":"event"}\n{"message":"jane@example.com"}',
        ),
      ),
      config,
      sentry,
    );
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe("upstream_unavailable");
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toMatchObject({
      level: "error",
      message: "monitoring_tunnel_upstream_failed",
      detail: "TimeoutError",
      route: "/api/monitoring",
    });
    expect(line).not.toContain("jane");
  });

  it("logs when Sentry answers with a server error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handleTunnelRequest(
      tunnelRequest(envelope({ dsn: DSN })),
      config,
      fakeSentry(new Response(null, { status: 503 })),
    );
    expect(response.status).toBe(503);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
