import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONSENT_COOKIE } from "@/lib/consent";
import { SensitiveValue } from "@/server/crypto";
import type { ErrorContext } from "@/server/monitoring";

// Sending analytics events (P10-07, D-034). Next.js's request headers and
// cookies, `after`, error monitoring and `fetch` are replaced, so these
// tests see exactly what is read, scheduled, sent and reported.

const request = vi.hoisted(() => ({
  headers: new Map<string, string>(),
  cookies: new Map<string, string>(),
  headerReads: 0,
  afterTasks: [] as (() => Promise<void>)[],
  /** False to act like a call outside a request, where `after` throws. */
  inRequest: true,
}));

vi.mock("next/headers", () => ({
  headers: async () => {
    request.headerReads += 1;
    return {
      get: (name: string) => request.headers.get(name.toLowerCase()) ?? null,
    };
  },
  cookies: async () => ({
    get: (name: string) => {
      const value = request.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
  }),
}));

vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => {
    if (!request.inRequest) {
      throw new Error("`after` was called outside a request scope.");
    }
    request.afterTasks.push(task);
  },
}));

const monitoring = vi.hoisted(() => ({
  reportError: vi.fn<(error: unknown, context?: ErrorContext) => Promise<void>>(
    async () => {},
  ),
}));
vi.mock("@/server/monitoring", () => monitoring);

const fetchMock = vi.fn<typeof fetch>();

const KEY = "phc_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefg";
const HOST = "https://us.i.posthog.com";
const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const USER = "0193a5b2-7c4d-7e8f-9a0b-0000000000aa";
const LISTING = "0193a5b2-7c4d-7e8f-9a0b-1c2d3e4f5a6b";
const ORDER = "0193a5b2-7c4d-7e8f-9a0b-aaaaaaaaaaaa";
const SESSION = "sess_8fK2mQ9xL4";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A sent event as the tests read it back. */
interface SentEvent {
  event: string;
  uuid: string;
  distinct_id: string;
  timestamp: string;
  options: Record<string, unknown>;
  properties: Record<string, unknown>;
}

interface SentRequest {
  url: string;
  init: RequestInit;
  headers: Record<string, string>;
  body: { created_at: string; batch: SentEvent[] };
}

function turnAnalyticsOn(host = HOST): void {
  vi.stubEnv("POSTHOG_PROJECT_KEY", KEY);
  vi.stubEnv("POSTHOG_HOST", host);
}

/** PostHog's answer for each event in the request: `ok` unless told otherwise. */
function answerWith(result = "ok"): void {
  fetchMock.mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as {
      batch: { uuid: string }[];
    };
    const results = Object.fromEntries(
      body.batch.map(({ uuid }) => [uuid, { result }]),
    );
    return new Response(JSON.stringify({ results }), { status: 200 });
  });
}

/** Runs what `after` scheduled, as Next.js does once the response is sent. */
async function finishResponse(): Promise<void> {
  const tasks = request.afterTasks.splice(0);
  await Promise.all(tasks.map((task) => task()));
}

function sentRequests(): SentRequest[] {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    init: init ?? {},
    headers: Object.fromEntries(new Headers(init?.headers).entries()),
    body: JSON.parse(String(init?.body)) as SentRequest["body"],
  }));
}

function onlySentEvent(): SentEvent {
  const requests = sentRequests();
  expect(requests).toHaveLength(1);
  const event = requests[0]?.body.batch[0];
  expect(requests[0]?.body.batch).toHaveLength(1);
  if (event === undefined) throw new Error("no event sent");
  return event;
}

/** Everything reported to monitoring, as one string, to search for leaks. */
function reportedText(): string {
  return JSON.stringify(
    monitoring.reportError.mock.calls.map(([error, context]) => ({
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : "",
      context,
    })),
  );
}

function reportedTags(): Record<string, string>[] {
  return monitoring.reportError.mock.calls.map(
    ([, context]) => context?.tags ?? {},
  );
}

beforeEach(() => {
  vi.stubEnv("POSTHOG_PROJECT_KEY", "");
  vi.stubEnv("POSTHOG_HOST", "");
  vi.stubEnv("MONITORING_RELEASE", SHA);
  vi.stubGlobal("fetch", fetchMock);
  request.headers.set("user-agent", CHROME);
  answerWith("ok");
});

afterEach(async () => {
  const { resetAnalyticsForTests } = await import("@/server/analytics");
  resetAnalyticsForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  monitoring.reportError.mockClear();
  request.headers.clear();
  request.cookies.clear();
  request.headerReads = 0;
  request.afterTasks.length = 0;
  request.inRequest = true;
});

describe("analytics without a PostHog project", () => {
  it("reads nothing, schedules nothing and sends nothing", async () => {
    const { captureEvent, captureBackgroundEvent } =
      await import("@/server/analytics");
    expect(
      await captureEvent(
        "question_asked",
        { listing_id: LISTING },
        { userId: USER, locale: "en" },
      ),
    ).toBe("off");
    expect(
      await captureBackgroundEvent(
        "payout_sent",
        { amount_cents: 100, currency: "usd" },
        { userId: USER, locale: "en" },
      ),
    ).toBe("off");
    await finishResponse();
    expect(request.headerReads).toBe(0);
    expect(request.afterTasks).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(monitoring.reportError).not.toHaveBeenCalled();
  });
});

describe("analytics with invalid settings", () => {
  it.each([
    "https://evil.example.com",
    "http://us.i.posthog.com",
    "https://us.i.posthog.com.evil.example.com",
  ])("refuses the host %s and stays off", async (host) => {
    turnAnalyticsOn(host);
    const { captureEvent } = await import("@/server/analytics");
    for (let i = 0; i < 3; i += 1) {
      expect(
        await captureEvent(
          "question_asked",
          { listing_id: LISTING },
          { userId: USER, locale: "en" },
        ),
      ).toBe("off");
    }
    await finishResponse();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(request.headerReads).toBe(0);
    // Reported once per process, naming the variable, never its value.
    expect(reportedTags()).toEqual([{ analytics_setting: "POSTHOG_HOST" }]);
    expect(reportedText()).not.toContain(host.replace("https://", ""));
    expect(reportedText()).not.toContain(KEY);
  });

  it("refuses a personal API key without printing it", async () => {
    const personalKey = "phx_SecretPersonalKey0123456789abcdef";
    vi.stubEnv("POSTHOG_PROJECT_KEY", personalKey);
    vi.stubEnv("POSTHOG_HOST", HOST);
    const { captureEvent } = await import("@/server/analytics");
    expect(
      await captureEvent(
        "question_asked",
        { listing_id: LISTING },
        { userId: USER, locale: "en" },
      ),
    ).toBe("off");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(reportedTags()).toEqual([
      { analytics_setting: "POSTHOG_PROJECT_KEY" },
    ]);
    expect(reportedText()).not.toContain(personalKey);
  });
});

describe("a visitor's event", () => {
  beforeEach(() => {
    turnAnalyticsOn();
  });

  it("is sent after the response, in the documented shape", async () => {
    const { captureEvent } = await import("@/server/analytics");
    const before = Date.now();
    expect(
      await captureEvent(
        "refund_requested",
        { order_id: ORDER, reason_code: "not_as_described" },
        { userId: USER, locale: "en" },
      ),
    ).toBe("scheduled");
    // Nothing goes out until the response is done.
    expect(fetchMock).not.toHaveBeenCalled();
    await finishResponse();

    const [sent] = sentRequests();
    expect(sent?.url).toBe("https://us.i.posthog.com/i/v1/analytics/events");
    expect(sent?.init.method).toBe("POST");
    expect(sent?.init.redirect).toBe("error");
    expect(sent?.init.signal).toBeInstanceOf(AbortSignal);
    expect(sent?.headers).toEqual({
      authorization: `Bearer ${KEY}`,
      "content-type": "application/json",
      "user-agent": "ai-market-server/a1b2c3d",
      "posthog-sdk-info": "ai-market-server/a1b2c3d",
      "posthog-request-id": expect.stringMatching(UUID_V7),
      "posthog-attempt": "1",
      "posthog-request-timestamp": expect.any(String),
    });
    expect(Object.keys(sent?.body ?? {})).toEqual(["created_at", "batch"]);

    const event = onlySentEvent();
    expect(event).toEqual({
      event: "refund_requested",
      uuid: expect.stringMatching(UUID_V7),
      distinct_id: USER,
      timestamp: expect.any(String),
      options: { process_person_profile: true },
      properties: {
        order_id: ORDER,
        reason_code: "not_as_described",
        user_id: USER,
        session_id: null,
        locale: "en",
        device_type: "desktop",
        app_version: "a1b2c3d",
        $geoip_disable: true,
      },
    });
    // occurred_at: now, in UTC with milliseconds.
    expect(event.timestamp).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    expect(Date.parse(event.timestamp)).toBeGreaterThanOrEqual(before);
    expect(monitoring.reportError).not.toHaveBeenCalled();
  });

  it("never carries the visitor's user agent or address", async () => {
    request.headers.set("user-agent", IPHONE);
    request.headers.set("x-forwarded-for", "203.0.113.7");
    const { captureEvent } = await import("@/server/analytics");
    await captureEvent(
      "question_asked",
      { listing_id: LISTING },
      { userId: null, locale: "en" },
    );
    await finishResponse();
    const [sent] = sentRequests();
    const wire = JSON.stringify(sent?.body);
    expect(wire).not.toContain("iPhone");
    expect(wire).not.toContain("203.0.113.7");
    expect(wire).not.toContain("$ip");
    expect(onlySentEvent().properties.device_type).toBe("phone");
  });

  it("gives a signed-out visitor a new random id per event and no profile", async () => {
    const { captureEvent } = await import("@/server/analytics");
    for (let i = 0; i < 2; i += 1) {
      await captureEvent(
        "question_asked",
        { listing_id: LISTING },
        { userId: null, locale: "en" },
      );
    }
    await finishResponse();
    const events = sentRequests().map(({ body }) => body.batch[0]);
    expect(events).toHaveLength(2);
    const [first, second] = events;
    expect(first?.distinct_id).toMatch(UUID);
    expect(second?.distinct_id).toMatch(UUID);
    expect(first?.distinct_id).not.toBe(second?.distinct_id);
    // Not the event id either, so the two can't be matched up.
    expect(first?.distinct_id).not.toBe(first?.uuid);
    expect(first?.options).toEqual({ process_person_profile: false });
    expect(first?.properties.user_id).toBeNull();
  });

  it("drops the session id without analytics consent", async () => {
    const { captureEvent } = await import("@/server/analytics");
    await captureEvent(
      "question_asked",
      { listing_id: LISTING },
      { userId: null, locale: "en", sessionId: SESSION },
    );
    await finishResponse();
    expect(onlySentEvent().properties.session_id).toBeNull();
    expect(JSON.stringify(sentRequests())).not.toContain(SESSION);
  });

  it("drops the session id when the browser sends Global Privacy Control", async () => {
    request.headers.set("sec-gpc", "1");
    const { captureEvent } = await import("@/server/analytics");
    await captureEvent(
      "question_asked",
      { listing_id: LISTING },
      { userId: null, locale: "en", sessionId: SESSION },
    );
    await finishResponse();
    expect(onlySentEvent().properties.session_id).toBeNull();
  });

  it("sends the session id with analytics consent", async () => {
    request.cookies.set(
      CONSENT_COOKIE,
      `v1.analytics.${Math.floor(Date.now() / 1000)}`,
    );
    const { captureEvent } = await import("@/server/analytics");
    await captureEvent(
      "question_asked",
      { listing_id: LISTING },
      { userId: null, locale: "en", sessionId: SESSION },
    );
    await finishResponse();
    expect(onlySentEvent().properties.session_id).toBe(SESSION);
  });

  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "",
  ])("skips a bot: %j", async (userAgent) => {
    request.headers.set("user-agent", userAgent);
    const { captureEvent } = await import("@/server/analytics");
    expect(
      await captureEvent(
        "question_asked",
        { listing_id: LISTING },
        { userId: null, locale: "en" },
      ),
    ).toBe("skipped_bot");
    await finishResponse();
    expect(request.afterTasks).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips a request without a user agent", async () => {
    request.headers.delete("user-agent");
    const { captureEvent } = await import("@/server/analytics");
    expect(
      await captureEvent(
        "question_asked",
        { listing_id: LISTING },
        { userId: null, locale: "en" },
      ),
    ).toBe("skipped_bot");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cleans the search query before it leaves the server", async () => {
    const { captureEvent } = await import("@/server/analytics");
    await captureEvent(
      "search_performed",
      {
        query: "invoice agent jane@example.com +1 555 123 4567",
        result_count: 12,
        filters: ["free"],
        sort: "relevance",
      },
      { userId: null, locale: "en" },
    );
    await finishResponse();
    expect(onlySentEvent().properties.query).toBe(
      "invoice agent [email] [number]",
    );
    expect(JSON.stringify(sentRequests())).not.toContain("jane@example.com");
  });
});

describe("a refused event", () => {
  beforeEach(() => {
    turnAnalyticsOn();
  });

  async function expectRefused(
    capture: Promise<string>,
    tags: Record<string, string>,
    secret?: string,
  ): Promise<void> {
    expect(await capture).toBe("rejected");
    await finishResponse();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(reportedTags()).toEqual([tags]);
    if (secret !== undefined) expect(reportedText()).not.toContain(secret);
  }

  it("is an unknown event", async () => {
    const { captureEvent } = await import("@/server/analytics");
    const name: string = "page_viewed";
    await expectRefused(
      // @ts-expect-error -- not a catalog event
      captureEvent(name, {}, { userId: null, locale: "en" }),
      { analytics_event: "page_viewed", analytics_reason: "unknown_event" },
    );
  });

  it("has an unknown property", async () => {
    const { captureEvent } = await import("@/server/analytics");
    const properties = { listing_id: LISTING, note: "hello Jane" };
    await expectRefused(
      captureEvent("question_asked", properties, {
        userId: null,
        locale: "en",
      }),
      {
        analytics_event: "question_asked",
        analytics_reason: "unknown_property",
        analytics_property: "note",
      },
      "hello Jane",
    );
  });

  it("holds a decrypted value", async () => {
    const { captureEvent } = await import("@/server/analytics");
    const secret = new SensitiveValue("Jane Doe, 1 Main St");
    await expectRefused(
      captureEvent(
        "refund_requested",
        // @ts-expect-error -- a SensitiveValue is not a string
        { order_id: ORDER, reason_code: secret },
        { userId: null, locale: "en" },
      ),
      {
        analytics_event: "refund_requested",
        analytics_reason: "sensitive_value",
        analytics_property: "reason_code",
      },
      "Jane Doe",
    );
  });

  it("holds an email address", async () => {
    const { captureEvent } = await import("@/server/analytics");
    await expectRefused(
      captureEvent(
        "refund_requested",
        { order_id: ORDER, reason_code: "jane@example.com" },
        { userId: null, locale: "en" },
      ),
      {
        analytics_event: "refund_requested",
        analytics_reason: "looks_like_email",
        analytics_property: "reason_code",
      },
      "jane@example.com",
    );
  });

  it.each([
    [
      "an email as the user id",
      { userId: "jane@example.com", locale: "en" },
      "user_id",
    ],
    ["an unknown locale", { userId: null, locale: "fr" }, "locale"],
    [
      "an event id that isn't a uuid",
      { userId: null, locale: "en", eventId: "1" },
      "event_id",
    ],
    [
      "a session id with free text",
      { userId: null, locale: "en", sessionId: "Jane Doe" },
      "session_id",
    ],
  ] as const)("has %s", async (_, context, property) => {
    const { captureEvent } = await import("@/server/analytics");
    await expectRefused(
      captureEvent("question_asked", { listing_id: LISTING }, context),
      {
        analytics_event: "question_asked",
        analytics_reason: "invalid_context",
        analytics_property: property,
      },
      "jane@example.com",
    );
  });
});

describe("a failed delivery", () => {
  beforeEach(() => {
    turnAnalyticsOn();
  });

  async function sendOne(): Promise<void> {
    const { captureEvent } = await import("@/server/analytics");
    expect(
      await captureEvent(
        "refund_requested",
        { order_id: ORDER, reason_code: "not_as_described" },
        { userId: USER, locale: "en" },
      ),
    ).toBe("scheduled");
    await expect(finishResponse()).resolves.toBeUndefined();
  }

  function expectReportedWithoutValues(tags: Record<string, string>): void {
    expect(reportedTags()).toEqual([
      { analytics_event: "refund_requested", ...tags },
    ]);
    const text = reportedText();
    for (const value of [KEY, USER, ORDER, "not_as_described", HOST]) {
      expect(text).not.toContain(value);
    }
    // The report carries no user id either: tags only.
    expect(monitoring.reportError.mock.calls[0]?.[1]).toEqual({
      tags: expect.any(Object),
    });
  }

  it("times out without throwing", async () => {
    fetchMock.mockRejectedValue(
      new DOMException(
        "The operation was aborted due to timeout",
        "TimeoutError",
      ),
    );
    await sendOne();
    expectReportedWithoutValues({ analytics_failure: "timeout" });
  });

  it("gives up after its timeout", async () => {
    const { DELIVERY_TIMEOUT_MS } = await import("@/server/analytics/posthog");
    expect(DELIVERY_TIMEOUT_MS).toBeLessThanOrEqual(3_000);
    // A server that never answers: only the signal fetch was given ends it.
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    const started = Date.now();
    await sendOne();
    expect(Date.now() - started).toBeGreaterThanOrEqual(
      DELIVERY_TIMEOUT_MS - 50,
    );
    expectReportedWithoutValues({ analytics_failure: "timeout" });
  }, 10_000);

  it.each([500, 502, 503, 401, 400])(
    "answers %i without throwing",
    async (status) => {
      fetchMock.mockResolvedValue(
        new Response(`{"error":"x","echo":"${KEY}"}`, { status }),
      );
      await sendOne();
      expectReportedWithoutValues({
        analytics_failure: "http_status",
        analytics_status: String(status),
      });
    },
  );

  it("fails on the network without throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await sendOne();
    expectReportedWithoutValues({ analytics_failure: "network" });
  });

  it("is dropped by PostHog", async () => {
    answerWith("drop");
    await sendOne();
    expectReportedWithoutValues({
      analytics_failure: "event_result",
      analytics_result: "drop",
    });
  });

  it("gets an answer without results", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 200 }));
    await sendOne();
    expectReportedWithoutValues({ analytics_failure: "malformed_response" });
  });

  it("counts a warning as delivered", async () => {
    answerWith("warning");
    await sendOne();
    expect(monitoring.reportError).not.toHaveBeenCalled();
  });

  it("survives error monitoring failing too", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    monitoring.reportError.mockRejectedValueOnce(new Error("sentry down"));
    await sendOne();
  });
});

describe("a background event", () => {
  beforeEach(() => {
    turnAnalyticsOn();
  });

  it("reads nothing from the request and has no device or session", async () => {
    // The request is Stripe's, not the buyer's: its headers say nothing
    // about the person, and a bot-looking user agent must not drop it.
    request.headers.set(
      "user-agent",
      "Stripe/1.0 (+https://stripe.com/docs/webhooks)",
    );
    request.cookies.set(
      CONSENT_COOKIE,
      `v1.analytics.${Math.floor(Date.now() / 1000)}`,
    );
    const { captureBackgroundEvent } = await import("@/server/analytics");
    const eventId = "0193a5b2-7c4d-7e8f-9a0b-bbbbbbbbbbbb";
    const occurredAt = new Date("2026-12-05T10:15:30.250Z");
    expect(
      await captureBackgroundEvent(
        "purchase_completed",
        {
          order_id: ORDER,
          value_cents: 4_900,
          currency: "usd",
          item_count: 2,
          payment_method_type: "card",
          is_first_purchase: true,
        },
        { userId: USER, locale: "en", eventId, occurredAt },
      ),
    ).toBe("scheduled");
    await finishResponse();
    expect(request.headerReads).toBe(0);
    const event = onlySentEvent();
    expect(event.uuid).toBe(eventId);
    expect(event.timestamp).toBe("2026-12-05T10:15:30.250Z");
    expect(event.properties).toMatchObject({
      user_id: USER,
      session_id: null,
      device_type: null,
      locale: "en",
    });
  });

  it("refuses an invalid time", async () => {
    const { captureBackgroundEvent } = await import("@/server/analytics");
    expect(
      await captureBackgroundEvent(
        "payout_sent",
        { amount_cents: 100, currency: "usd" },
        { userId: USER, locale: "en", occurredAt: new Date(Number.NaN) },
      ),
    ).toBe("rejected");
    expect(reportedTags()).toEqual([
      {
        analytics_event: "payout_sent",
        analytics_reason: "invalid_context",
        analytics_property: "occurred_at",
      },
    ]);
  });
});

describe("outside a request", () => {
  it("still sends, without throwing", async () => {
    turnAnalyticsOn();
    request.inRequest = false;
    const { captureBackgroundEvent } = await import("@/server/analytics");
    expect(
      await captureBackgroundEvent(
        "payout_sent",
        { amount_cents: 100, currency: "usd" },
        { userId: USER, locale: "en" },
      ),
    ).toBe("scheduled");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(sentRequests()).toHaveLength(1));
    expect(monitoring.reportError).not.toHaveBeenCalled();
  });
});
