// The same-origin tunnel for browser error reports (P0-09a, D-025). The
// browser SDK posts its envelopes to /api/monitoring instead of to Sentry, so
// the Content Security Policy needs no Sentry origin and the reports aren't
// lost to ad blockers.
//
// Not an open relay: it forwards only envelopes addressed to our own DSN, only
// to the Sentry URL built from our own settings, and only up to
// MAX_ENVELOPE_BYTES. Nothing of the browser's request goes on except the
// body: no IP address, cookies or other headers. Rate limits come with P1-12.

import {
  envelopeUrl,
  parseSentryDsn,
  type MonitoringConfig,
} from "@/lib/monitoring/config";

/**
 * The largest envelope accepted. An error event with 30 breadcrumbs is a few
 * kilobytes to a few tens of kilobytes.
 */
export const MAX_ENVELOPE_BYTES = 128 * 1024;

const UPSTREAM_TIMEOUT_MS = 10_000;

// Sentry's answers that tell the SDK to back off, passed back unchanged.
const RATE_LIMIT_HEADERS = ["retry-after", "x-sentry-rate-limits"];

const ROUTE = "/api/monitoring";

const NEWLINE = 0x0a;

function newRequestId(): string {
  return `req_${crypto.randomUUID().replaceAll("-", "")}`;
}

/** An error in the API's one shape (.claude/rules/api.md). */
function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
): Response {
  return Response.json(
    { error: { code, message, request_id: requestId } },
    { status },
  );
}

type BodyResult =
  | { ok: true; body: Uint8Array<ArrayBuffer> }
  | { ok: false; reason: "too_large" | "unreadable" };

/**
 * Reads the body, stopping as soon as it passes `limit` bytes. A visitor who
 * leaves mid-upload makes the read fail; that is answered, not reported as
 * an error.
 */
async function readLimitedBody(
  request: Request,
  limit: number,
): Promise<BodyResult> {
  if (request.body === null) {
    return { ok: true, body: new Uint8Array() };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, body };
}

/**
 * The DSN an envelope is addressed to, from its first line (a JSON object),
 * or null when the envelope has none.
 */
function envelopeDsn(body: Uint8Array): string | null {
  const end = body.indexOf(NEWLINE);
  const headerBytes = end === -1 ? body : body.subarray(0, end);
  let header: unknown;
  try {
    header = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(headerBytes),
    );
  } catch {
    return null;
  }
  if (typeof header !== "object" || header === null || !("dsn" in header)) {
    return null;
  }
  return typeof header.dsn === "string" ? header.dsn : null;
}

function logUpstreamFailure(requestId: string, detail: string): void {
  // Structured, with no part of the envelope in it (CLAUDE.md, Logging).
  console.error(
    JSON.stringify({
      level: "error",
      message: "monitoring_tunnel_upstream_failed",
      detail,
      route: ROUTE,
      request_id: requestId,
      user_id: null,
    }),
  );
}

/**
 * Handles a POST to /api/monitoring. `config` is null when monitoring is off,
 * and the route then doesn't exist.
 */
export async function handleTunnelRequest(
  request: Request,
  config: MonitoringConfig | null,
  fetchUpstream: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (config === null) {
    return errorResponse(404, "not_found", "Not found.", requestId);
  }

  // Browsers send a Content-Length with every envelope, so a large body is
  // turned away before any of it is read.
  const contentLength = request.headers.get("content-length");
  if (contentLength === null || !/^\d+$/.test(contentLength)) {
    return errorResponse(
      411,
      "length_required",
      "A Content-Length header is required.",
      requestId,
    );
  }
  if (Number(contentLength) > MAX_ENVELOPE_BYTES) {
    return errorResponse(
      413,
      "envelope_too_large",
      "The report is too large.",
      requestId,
    );
  }
  // The header can understate the body, so the limit holds while reading.
  const read = await readLimitedBody(request, MAX_ENVELOPE_BYTES);
  if (!read.ok) {
    return read.reason === "too_large"
      ? errorResponse(
          413,
          "envelope_too_large",
          "The report is too large.",
          requestId,
        )
      : errorResponse(
          400,
          "unreadable_body",
          "The report could not be read.",
          requestId,
        );
  }
  const { body } = read;

  const dsn = envelopeDsn(body);
  if (dsn === null) {
    return errorResponse(
      400,
      "invalid_envelope",
      "The report is not a Sentry envelope with a DSN.",
      requestId,
    );
  }
  if (parseSentryDsn(dsn)?.dsn !== config.dsn.dsn) {
    return errorResponse(
      403,
      "dsn_not_allowed",
      "Reports are accepted for this site's project only.",
      requestId,
    );
  }

  let upstream: Response;
  try {
    upstream = await fetchUpstream(envelopeUrl(config.dsn), {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope" },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    logUpstreamFailure(
      requestId,
      error instanceof Error ? error.name : "unknown error",
    );
    return errorResponse(
      502,
      "upstream_unavailable",
      "The report could not be delivered.",
      requestId,
    );
  }
  // Sentry's body is an event id the SDK doesn't read.
  await upstream.body?.cancel();
  if (upstream.status >= 500) {
    logUpstreamFailure(requestId, `status ${upstream.status}`);
  }

  const headers = new Headers();
  for (const name of RATE_LIMIT_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }
  return new Response(null, { status: upstream.status, headers });
}
