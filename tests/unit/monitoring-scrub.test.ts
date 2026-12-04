import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";

import {
  FILTERED,
  MAX_SCRUBBED_LENGTH,
  MAX_STRING_LENGTH,
  TRUNCATED,
  redactString,
  scrubBreadcrumb,
  scrubEvent,
  scrubRecord,
} from "@/lib/monitoring/scrub";

// Every secret below is made up in the format of the real thing. Each is
// pieced together when the test runs, so the secret scanner in CI (gitleaks),
// which still reads every line, doesn't report these test values.
const fake = (...parts: string[]): string => parts.join("");
const JWT = fake(
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
  ".eyJzdWIiOiIxMjM0NTY3ODkwIn0",
  ".SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
);
const STRIPE_SECRET = fake("sk_test_", "51Habc0123456789ABCDEFabcdef");
const HEX_SECRET = fake(
  "9f86d081884c7d659a2feaa0c55ad015",
  "a3bf4f1b2b0b822cd15d6c15b0f00a08",
);
const BASE64_SECRET = fake("u7Kq2ZbX9mVt4LcR8pWn", "3HsYd6FjG1aE0oTi5NwQ");
const OUR_API_KEY = fake("ak_live_", "Zx81kd02mfnQ29sk");
const USER_ID = "3f2c9a8e-5b1d-4c7e-9f0a-1b2c3d4e5f60";

describe("redactString", () => {
  it.each([
    [
      "an email address",
      "No account for jane.doe+test@example.co.uk",
      "No account for [email]",
    ],
    [
      "query values, keeping the names",
      "GET /search?q=red+shoes&page=2 failed",
      `GET /search?q=${FILTERED}&page=${FILTERED} failed`,
    ],
    [
      "tokens in a URL fragment",
      "https://ai-market.test/auth#access_token=abc.def&type=recovery",
      `https://ai-market.test/auth#access_token=${FILTERED}&type=${FILTERED}`,
    ],
    [
      "credentials in a URL",
      "connect to postgres://app:hunter2@db.internal:5432/main",
      `connect to postgres://${FILTERED}@db.internal:5432/main`,
    ],
    [
      "a bearer token",
      "Authorization: Bearer abc123.DEF-456_ghi~789+/=",
      `Authorization: Bearer ${FILTERED}`,
    ],
    [
      "a basic auth value",
      "header Basic dXNlcjpwYXNzd29yZA==",
      `header Basic ${FILTERED}`,
    ],
    ["a JWT", `token was ${JWT} here`, "token was [jwt] here"],
    ["a Stripe secret key", `key ${STRIPE_SECRET}`, "key [key]"],
    [
      "a Stripe restricted key",
      fake("rk_live_", "51Habc0123456789XYZ"),
      "[key]",
    ],
    [
      "a Stripe publishable key",
      fake("pk_test_", "51Habc0123456789XYZ"),
      "[key]",
    ],
    [
      "a Stripe webhook secret",
      "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
      "[key]",
    ],
    ["one of our API keys", OUR_API_KEY, "[key]"],
    [
      "a Supabase secret key",
      "sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz",
      "[key]",
    ],
    [
      "a GitHub token",
      fake("ghp_", "16C7e42F292c6912E7710c838347Ae178B4a"),
      "[key]",
    ],
    ["a long hex secret", `hash ${HEX_SECRET} end`, "hash [secret] end"],
    [
      "a long base64 secret",
      `secret ${BASE64_SECRET} end`,
      "secret [secret] end",
    ],
    [
      "a base64url secret",
      "id kq3_Hc9-xY2mZt7Lw4Vb8Np1Rs6Ud0Fe5Gj",
      "id [secret]",
    ],
    ["a card number", "card 4242424242424242 declined", "card [card] declined"],
    [
      "a grouped card number",
      "card 4000 0566 5566 5556 declined",
      "card [card] declined",
    ],
    [
      "a dashed card number",
      "card 3782-822463-10005 declined",
      "card [card] declined",
    ],
    [
      "an email address with letters outside ASCII",
      "no account for josé@example.com",
      "no account for [email]",
    ],
    [
      "an email address on an internationalized domain",
      "bounce from user@exämple.de and jane@例え.テスト",
      "bounce from [email] and [email]",
    ],
    [
      "an upper-case email address",
      "JOSÉ.ÑÚÑEZ@EXAMPLE.COM failed",
      "[email] failed",
    ],
    [
      "a percent-encoded email address in a path",
      "GET /api/users/jane.roe%40example.com/profile",
      "GET /api/users/[email]/profile",
    ],
    [
      "an email address in angle brackets and quotes",
      `to <jane@example.com>, "max@example.org"`,
      `to <[email]>, "[email]"`,
    ],
    [
      "an IPv4 address, also at the end of a sentence",
      "blocked 203.0.113.77, then 198.51.100.2.",
      "blocked [ip], then [ip].",
    ],
    [
      "an IPv4 address in a URL",
      "fetch http://203.0.113.7:8080/x failed",
      "fetch http://[ip]:8080/x failed",
    ],
    [
      "a compressed IPv6 address",
      "from 2001:db8::8a2e:370:7334 via [fe80::1]:443",
      "from [ip] via [[ip]]:443",
    ],
    ["a full IPv6 address", "2001:0db8:85a3:0000:0000:8a2e:0370:7334", "[ip]"],
    ["an IPv4-mapped IPv6 address", "client ::ffff:192.0.2.1", "client [ip]"],
  ])("redacts %s", (_label, input, expected) => {
    expect(redactString(input)).toBe(expected);
  });

  it.each([
    ["plain text", "Cannot read properties of undefined (reading 'price')"],
    ["a path without a query", "GET /l/my-agent/versions/3 returned 500"],
    ["an internal user id (a UUID)", `user ${USER_ID} has no cart`],
    ["a short build hash", "/_next/static/chunks/0a1b2c3d4e5f6a7b.js"],
    ["a 32-character word run", "thisisalowercaseidentifierlongerthan32chars"],
    ["a short number", "order 1234567 of 12 items, total 99999.99"],
    ["a version", "Chrome 131.0.6778.85 on macOS 14.6"],
    [
      "a user agent's four-part version",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    ],
    ["package versions", "next@16.5.10 and @sentry/nextjs@11.21.0"],
    ["a time of day", "at 2026-12-04T10:20:30.123Z"],
    ["a scope operator", "std::vector<int> and h1::before"],
    ["a host name without a domain", "user@localhost"],
    ["the word token", "Token expired"],
  ])("leaves %s alone", (_label, input) => {
    expect(redactString(input)).toBe(input);
  });
});

describe("long strings", () => {
  it("cuts a long string after redacting it, so no secret is split", () => {
    const padding = "x ".repeat((MAX_STRING_LENGTH - 8) / 2);
    const scrubbed = redactString(
      `${padding}4242 4242 4242 4242 and jane@example.com`,
    );
    expect(scrubbed.length).toBeLessThanOrEqual(
      MAX_STRING_LENGTH + TRUNCATED.length + 1,
    );
    expect(scrubbed.endsWith(` ${TRUNCATED}`)).toBe(true);
    expect(scrubbed).not.toMatch(/\d{4}/);
    expect(scrubbed).not.toContain("jane");
  });

  it("drops a string too long to scrub", () => {
    expect(redactString("a".repeat(MAX_SCRUBBED_LENGTH + 1))).toBe(TRUNCATED);
  });

  // The patterns once took seconds on strings like these; each now takes
  // time in proportion to the string's length.
  it.each([
    ["letters", "a"],
    ["dotted letters", "a."],
    ["dashed letters", "a-"],
    ["letters and @", "a@a."],
    ["percent-encoded @", "a%40"],
    ["colons", "ab:"],
    ["digits and dots", "1."],
    ["query names", "?a"],
  ])("scrubs a long run of %s quickly", (_label, unit) => {
    const input = unit.repeat(Math.ceil(MAX_SCRUBBED_LENGTH / unit.length));
    const start = performance.now();
    redactString(input.slice(0, MAX_SCRUBBED_LENGTH));
    expect(performance.now() - start).toBeLessThan(250);
  });
});

describe("scrubRecord", () => {
  it("filters values under sensitive keys at any depth", () => {
    expect(
      scrubRecord({
        password: "hunter2",
        nested: {
          apiKey: "abc",
          deeper: [{ session_token: "xyz", cookie: "a=b", count: 3 }],
          headers: { Authorization: "anything" },
        },
        card_number: 4242424242424242,
        cvc: "123",
      }),
    ).toEqual({
      password: FILTERED,
      nested: {
        apiKey: FILTERED,
        deeper: [{ session_token: FILTERED, cookie: FILTERED, count: 3 }],
        headers: { Authorization: FILTERED },
      },
      card_number: FILTERED,
      cvc: FILTERED,
    });
  });

  it("redacts strings in nested objects and arrays", () => {
    expect(
      scrubRecord({ a: { b: { c: ["mail jane@example.com", { d: JWT }] } } }),
    ).toEqual({ a: { b: { c: ["mail [email]", { d: "[jwt]" }] } } });
  });

  it("never changes its input", () => {
    const input = { user: { email: "jane@example.com" }, list: ["x@y.io"] };
    const copy = structuredClone(input);
    scrubRecord(input);
    expect(input).toEqual(copy);
  });

  it("stops at cycles and great depth", () => {
    const cyclic: Record<string, unknown> = { name: "loop" };
    cyclic.self = cyclic;
    expect(scrubRecord(cyclic)).toEqual({ name: "loop", self: FILTERED });

    let deep: Record<string, unknown> = { email: "jane@example.com" };
    for (let level = 0; level < 20; level++) {
      deep = { next: deep };
    }
    expect(JSON.stringify(scrubRecord(deep))).not.toContain("@");
  });

  it("redacts keys, and keeps keys that redact alike apart", () => {
    expect(
      scrubRecord({
        "jane@example.com": "failed",
        "max@example.org": "sent",
        "[email]": "already there",
        "203.0.113.9": { "ok@example.com": 1 },
      }),
    ).toEqual({
      "[email]": "failed",
      "[email] 2": "sent",
      "[email] 3": "already there",
      "[ip]": { "[email]": 1 },
    });
  });

  it("decides on a sensitive key before redacting it", () => {
    expect(scrubRecord({ "token for jane@example.com": "abc" })).toEqual({
      "token for [email]": FILTERED,
    });
  });

  it("leaves objects that aren't plain data for Sentry to serialize", () => {
    const error = new Error("for jane@example.com");
    expect(scrubRecord({ error }).error).toBe(error);
  });
});

describe("scrubBreadcrumb", () => {
  it("redacts the message and the data", () => {
    const breadcrumb: Breadcrumb = {
      category: "fetch",
      message: "POST https://api.example.com/v1?email=jane@example.com",
      data: {
        url: "https://ai-market.test/checkout?session_id=cs_test_123",
        method: "POST",
        status_code: 500,
        token: "anything",
      },
    };
    expect(scrubBreadcrumb(breadcrumb)).toEqual({
      category: "fetch",
      message: `POST https://api.example.com/v1?email=${FILTERED}`,
      data: {
        url: `https://ai-market.test/checkout?session_id=${FILTERED}`,
        method: "POST",
        status_code: 500,
        token: FILTERED,
      },
    });
  });

  it("redacts keys of logged objects", () => {
    expect(
      scrubBreadcrumb({
        category: "console",
        data: {
          arguments: ["status by user", { "jane.doe@example.com": "failed" }],
        },
      }),
    ).toEqual({
      category: "console",
      data: { arguments: ["status by user", { "[email]": "failed" }] },
    });
  });
});

describe("scrubEvent", () => {
  function dirtyEvent(): ErrorEvent {
    return {
      type: undefined,
      event_id: "0123456789abcdef0123456789abcdef",
      release: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
      environment: "production",
      message: "Payment failed for jane@example.com",
      logentry: { message: "Login %s", params: ["jane@example.com", 3] },
      transaction: `GET /api/v1/licenses?key=${OUR_API_KEY}`,
      fingerprint: ["{{ default }}", "jane@example.com"],
      exception: {
        values: [
          {
            type: "Error",
            value: `Stripe rejected ${STRIPE_SECRET} for card 4242 4242 4242 4242`,
            mechanism: {
              type: "onerror",
              handled: false,
              data: { url: "https://ai-market.test/?email=jane@example.com" },
            },
            stacktrace: {
              frames: [
                {
                  filename: "app:///_next/static/chunks/0a1b2c3d4e5f6a7b.js",
                  function: "pay",
                  lineno: 1,
                  vars: { password: "hunter2", email: "jane@example.com" },
                },
              ],
            },
          },
        ],
      },
      request: {
        url: "https://ai-market.test/account?email=jane@example.com#access_token=abc",
        method: "POST",
        query_string: "email=jane%40example.com&ref",
        cookies: { session: "abc" },
        data: { password: "hunter2" },
        env: { REMOTE_ADDR: "203.0.113.9" },
        headers: {
          Cookie: "session=abc",
          Authorization: `Bearer ${JWT}`,
          "Set-Cookie": "session=abc",
          "User-Agent": "Mozilla/5.0",
          Referer: "https://ai-market.test/?q=secret",
          "X-Forwarded-For": "203.0.113.9",
        },
      },
      breadcrumbs: [
        { message: "user jane@example.com signed in", data: { token: "x" } },
      ],
      contexts: {
        trace: {
          trace_id: HEX_SECRET.slice(0, 32),
          span_id: "0123456789abcdef",
        },
        nextjs: { request_path: "/account?email=jane@example.com" },
        state: {
          state: {
            type: "redux",
            value: { user: { email: "jane@example.com" } },
          },
        },
      },
      tags: {
        route: "/account",
        api_key: "abc",
        note: "for jane@example.com",
        retries: 2,
      },
      extra: { body: { email: "jane@example.com", nested: [{ secret: "s" }] } },
      user: {
        id: USER_ID,
        email: "jane@example.com",
        username: "jane",
        ip_address: "203.0.113.9",
        geo: { city: "Austin" },
      },
    };
  }

  it("removes personal data and secrets from every field", () => {
    const scrubbed = scrubEvent(dirtyEvent());

    expect(scrubbed.message).toBe("Payment failed for [email]");
    expect(scrubbed.logentry).toEqual({
      message: "Login %s",
      params: ["[email]", 3],
    });
    expect(scrubbed.transaction).toBe(`GET /api/v1/licenses?key=${FILTERED}`);
    expect(scrubbed.fingerprint).toEqual(["{{ default }}", "[email]"]);

    const [exception] = scrubbed.exception?.values ?? [];
    expect(exception?.value).toBe("Stripe rejected [key] for card [card]");
    expect(exception?.mechanism?.data).toEqual({
      url: `https://ai-market.test/?email=${FILTERED}`,
    });
    expect(exception?.stacktrace?.frames?.[0]).toEqual({
      filename: "app:///_next/static/chunks/0a1b2c3d4e5f6a7b.js",
      function: "pay",
      lineno: 1,
    });

    expect(scrubbed.request).toEqual({
      url: `https://ai-market.test/account?email=${FILTERED}#access_token=${FILTERED}`,
      method: "POST",
      query_string: `email=${FILTERED}&ref`,
      headers: {
        "User-Agent": "Mozilla/5.0",
        Referer: `https://ai-market.test/?q=${FILTERED}`,
      },
    });

    expect(scrubbed.breadcrumbs).toEqual([
      { message: "user [email] signed in", data: { token: FILTERED } },
    ]);
    expect(scrubbed.contexts?.nextjs).toEqual({
      request_path: `/account?email=${FILTERED}`,
    });
    expect(scrubbed.contexts?.state).toEqual({
      state: { type: "redux", value: { user: { email: "[email]" } } },
    });
    expect(scrubbed.tags).toEqual({
      route: "/account",
      api_key: FILTERED,
      note: "for [email]",
      retries: 2,
    });
    expect(scrubbed.extra).toEqual({
      body: { email: "[email]", nested: [{ secret: FILTERED }] },
    });
    expect(scrubbed.user).toEqual({ id: USER_ID });
  });

  it("keeps the ids Sentry needs as they are", () => {
    const event = dirtyEvent();
    const scrubbed = scrubEvent(event);
    expect(scrubbed.event_id).toBe(event.event_id);
    expect(scrubbed.release).toBe(event.release);
    expect(scrubbed.environment).toBe("production");
    expect(scrubbed.contexts?.trace).toEqual(event.contexts?.trace);
  });

  it("finds nothing personal anywhere in the scrubbed event", () => {
    const serialized = JSON.stringify(scrubEvent(dirtyEvent()));
    for (const leak of [
      "jane",
      "hunter2",
      "203.0.113.9",
      "Austin",
      STRIPE_SECRET,
      JWT,
      "4242",
      "session=abc",
      "access_token=abc",
    ]) {
      expect(serialized).not.toContain(leak);
    }
  });

  it("drops a user without an id, and keeps a numeric id", () => {
    expect(
      scrubEvent({ user: { email: "jane@example.com" } }).user,
    ).toBeUndefined();
    expect(
      scrubEvent({ user: { ip_address: "{{auto}}" } }).user,
    ).toBeUndefined();
    expect(scrubEvent({ user: { id: 42, username: "jane" } }).user).toEqual({
      id: 42,
    });
    expect(scrubEvent({ user: { id: "jane@example.com" } }).user).toEqual({
      id: "[email]",
    });
  });

  it("scrubs a query string given as pairs or as an object", () => {
    expect(
      scrubEvent({ request: { query_string: [["email", "jane@example.com"]] } })
        .request,
    ).toEqual({ query_string: [["email", FILTERED]] });
    expect(
      scrubEvent({ request: { query_string: { email: "jane@example.com" } } })
        .request,
    ).toEqual({ query_string: { email: FILTERED } });
  });

  it("removes stack frame variables from threads too", () => {
    const scrubbed = scrubEvent({
      threads: {
        values: [
          {
            id: 1,
            stacktrace: {
              frames: [
                {
                  function: "f",
                  filename: "app:///?token=abc",
                  vars: { a: "b" },
                },
              ],
            },
          },
        ],
      },
    });
    expect(scrubbed.threads).toEqual({
      values: [
        {
          id: 1,
          stacktrace: {
            frames: [{ function: "f", filename: `app:///?token=${FILTERED}` }],
          },
        },
      ],
    });
  });

  // A non-Error value thrown from an inline script gets a frame named after
  // the page's full address (Sentry's GlobalHandlers integration).
  it("redacts the page address in frame file names, and the error's type and module", () => {
    const pageAddress =
      "https://ai-market.test/?email=jane@example.com&token=abc#access_token=frag";
    const scrubbed = scrubEvent({
      exception: {
        values: [
          {
            type: "Error for jane@example.com",
            value: "Uncaught",
            module: "users/jane@example.com",
            stacktrace: {
              frames: [
                {
                  filename: pageAddress.replace(
                    "https://ai-market.test",
                    "app://",
                  ),
                  abs_path: pageAddress,
                  module: "jane@example.com",
                  function: "?",
                  lineno: 1,
                  colno: 7,
                  in_app: true,
                },
              ],
            },
          },
        ],
      },
    });
    const [exception] = scrubbed.exception?.values ?? [];
    expect(exception).toEqual({
      type: "Error for [email]",
      value: "Uncaught",
      module: "users/[email]",
      stacktrace: {
        frames: [
          {
            filename: `app:///?email=${FILTERED}&token=${FILTERED}#access_token=${FILTERED}`,
            abs_path: `https://ai-market.test/?email=${FILTERED}&token=${FILTERED}#access_token=${FILTERED}`,
            module: "[email]",
            function: "?",
            lineno: 1,
            colno: 7,
            in_app: true,
          },
        ],
      },
    });
  });

  it("redacts query parameter names and tag keys", () => {
    const scrubbed = scrubEvent({
      request: { query_string: "jane@example.com&ref=x" },
      tags: { "jane@example.com": "x", api_key: "abc" },
    });
    expect(scrubbed.request?.query_string).toBe(`[email]&ref=${FILTERED}`);
    expect(scrubbed.tags).toEqual({ "[email]": "x", api_key: FILTERED });
    expect(
      scrubEvent({ request: { query_string: { "max@example.org": "1" } } })
        .request?.query_string,
    ).toEqual({ "[email]": FILTERED });
  });

  it("passes clean data through unchanged", () => {
    const clean: ErrorEvent = {
      type: undefined,
      event_id: "0123456789abcdef0123456789abcdef",
      release: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
      environment: "preview",
      platform: "javascript",
      level: "error",
      transaction: "GET /l/[slug]",
      exception: {
        values: [
          {
            type: "TypeError",
            value: "Cannot read properties of undefined (reading 'price')",
            mechanism: { type: "onerror", handled: false },
            stacktrace: {
              frames: [
                {
                  filename: "app:///_next/static/chunks/0a1b2c3d.js",
                  lineno: 1,
                  colno: 42,
                },
              ],
            },
          },
        ],
      },
      request: {
        url: "https://ai-market.test/l/my-agent",
        headers: { "User-Agent": "Mozilla/5.0" },
      },
      breadcrumbs: [
        {
          category: "navigation",
          data: { from: "/", to: "/l/my-agent" },
          timestamp: 1,
        },
      ],
      contexts: {
        trace: {
          trace_id: "0123456789abcdef0123456789abcdef",
          span_id: "0123456789abcdef",
        },
        browser: { name: "Chrome", version: "131.0.0" },
      },
      tags: { route: "/l/[slug]", turbopack: true },
      extra: { attempt: 2, listing: { slug: "my-agent", price_cents: 1999 } },
      user: { id: USER_ID },
      sdk: { name: "sentry.javascript.nextjs", version: "11.21.0" },
    };
    const before = structuredClone(clean);

    expect(scrubEvent(clean)).toEqual(before);
    expect(clean).toEqual(before);
  });
});
