import { describe, expect, it } from "vitest";

import { SensitiveValue } from "@/server/crypto";
import type { EventProperties } from "@/server/analytics";
import { cleanSearchQuery } from "@/server/analytics/search-query";
import { looksLikeEmail, validateEvent } from "@/server/analytics/validate";

// The analytics catalog's strict checks (P10-07, D-034): exactly the listed
// properties, each of its kind, no decrypted values and no email addresses.

const LISTING = "0193a5b2-7c4d-7e8f-9a0b-1c2d3e4f5a6b";
const ORDER = "0193a5b2-7c4d-7e8f-9a0b-aaaaaaaaaaaa";

const purchase: EventProperties<"purchase_completed"> = {
  order_id: ORDER,
  value_cents: 4_900,
  currency: "usd",
  item_count: 2,
  payment_method_type: "card",
  is_first_purchase: true,
};

describe("validateEvent", () => {
  it("accepts an event with exactly its properties", () => {
    expect(validateEvent("purchase_completed", purchase)).toEqual({
      ok: true,
      properties: purchase,
    });
    expect(validateEvent("seller_onboarding_started", {})).toEqual({
      ok: true,
      properties: {},
    });
  });

  it("refuses an event the catalog doesn't list", () => {
    expect(validateEvent("page_viewed", {})).toEqual({
      ok: false,
      reason: "unknown_event",
    });
    // Browser events wait for their own task.
    expect(validateEvent("listing_viewed", {})).toMatchObject({
      reason: "unknown_event",
    });
    // Inherited names are not events.
    expect(validateEvent("toString", {})).toMatchObject({
      reason: "unknown_event",
    });
  });

  it("refuses a property the event doesn't list", () => {
    expect(
      validateEvent("purchase_completed", { ...purchase, email: "x" }),
    ).toEqual({ ok: false, reason: "unknown_property", property: "email" });
    // A common property is filled in by the module, never by the caller.
    expect(
      validateEvent("purchase_completed", { ...purchase, user_id: ORDER }),
    ).toMatchObject({ reason: "unknown_property", property: "user_id" });
  });

  it("refuses an event with a property missing", () => {
    const rest = Object.fromEntries(
      Object.entries(purchase).filter(([name]) => name !== "currency"),
    );
    expect(validateEvent("purchase_completed", rest)).toEqual({
      ok: false,
      reason: "missing_property",
      property: "currency",
    });
  });

  it("refuses properties that aren't a plain object", () => {
    for (const properties of [null, "x", [], new Map(), new Date()]) {
      expect(validateEvent("question_asked", properties)).toMatchObject({
        reason: "wrong_type",
      });
    }
  });

  it.each([
    ["a uuid that isn't one", "question_asked", { listing_id: "42" }],
    [
      "an uppercase uuid",
      "question_asked",
      { listing_id: LISTING.toUpperCase() },
    ],
    ["a number for a uuid", "question_asked", { listing_id: 42 }],
    ["an object", "question_asked", { listing_id: { id: LISTING } }],
    [
      "a code with spaces",
      "refund_requested",
      { order_id: ORDER, reason_code: "not as described" },
    ],
    [
      "a value outside the listed ones",
      "two_factor_enabled",
      { factor: "sms" },
    ],
    ["a negative count", "payout_sent", { amount_cents: -1, currency: "usd" }],
    ["a fraction", "payout_sent", { amount_cents: 1.5, currency: "usd" }],
    [
      "an unsafe integer",
      "payout_sent",
      { amount_cents: 2 ** 53, currency: "usd" },
    ],
    ["NaN", "payout_sent", { amount_cents: Number.NaN, currency: "usd" }],
    [
      "a string for a count",
      "payout_sent",
      { amount_cents: "100", currency: "usd" },
    ],
    [
      "an uppercase currency",
      "payout_sent",
      { amount_cents: 100, currency: "USD" },
    ],
    ["a rating of 6", "review_submitted", { listing_id: LISTING, rating: 6 }],
    ["a rating of 0", "review_submitted", { listing_id: LISTING, rating: 0 }],
    [
      "a string for a boolean",
      "purchase_completed",
      { ...purchase, is_first_purchase: "true" },
    ],
    [
      "a version with spaces",
      "download_started",
      { listing_id: LISTING, version: "1.0 beta" },
    ],
    [
      "free text in a filter",
      "search_no_results",
      { query: "x", filters: ["Seller Name"] },
    ],
    [
      "too many filters",
      "search_no_results",
      { query: "x", filters: Array.from({ length: 21 }, () => "free") },
    ],
    ["a number for a query", "search_no_results", { query: 1, filters: [] }],
  ])("refuses %s", (_, event, properties) => {
    expect(validateEvent(event, properties)).toMatchObject({
      ok: false,
      reason: "wrong_type",
    });
  });

  it("refuses a decrypted value wherever it is put", () => {
    const secret = new SensitiveValue("Jane Doe");
    expect(validateEvent("question_asked", { listing_id: secret })).toEqual({
      ok: false,
      reason: "sensitive_value",
      property: "listing_id",
    });
    expect(
      validateEvent("search_no_results", { query: secret, filters: [] }),
    ).toMatchObject({ reason: "sensitive_value", property: "query" });
    expect(
      validateEvent("search_no_results", { query: "x", filters: [secret] }),
    ).toMatchObject({ reason: "sensitive_value", property: "filters" });
  });

  it("refuses an email address in any property but the query", () => {
    expect(
      validateEvent("refund_requested", {
        order_id: ORDER,
        reason_code: "jane@example.com",
      }),
    ).toEqual({
      ok: false,
      reason: "looks_like_email",
      property: "reason_code",
    });
    expect(
      validateEvent("search_no_results", {
        query: "x",
        filters: ["seller:jane@example.com"],
      }),
    ).toMatchObject({ reason: "looks_like_email", property: "filters" });
  });

  it("cleans the search query instead of refusing it", () => {
    expect(
      validateEvent("search_no_results", {
        query: "invoice bot for jane@example.com",
        filters: ["free", "price:0-1000"],
      }),
    ).toEqual({
      ok: true,
      properties: {
        query: "invoice bot for [email]",
        filters: ["free", "price:0-1000"],
      },
    });
  });

  it("only takes the listed properties' types at compile time", () => {
    const extra: EventProperties<"question_asked"> = {
      listing_id: LISTING,
      // @ts-expect-error -- an unknown property
      email: "x",
    };
    // @ts-expect-error -- a missing property
    const missing: EventProperties<"payout_sent"> = { amount_cents: 1 };
    // @ts-expect-error -- a value outside the listed ones
    const factor: EventProperties<"two_factor_enabled"> = { factor: "sms" };
    const secret: EventProperties<"question_asked"> = {
      // @ts-expect-error -- a decrypted value is not a string
      listing_id: new SensitiveValue("x"),
    };
    expect([extra, missing, factor, secret]).toHaveLength(4);
  });
});

describe("looksLikeEmail", () => {
  it.each([
    "jane@example.com",
    "contact me: jane.doe+shop@mail.example.co.uk",
    "a@b.c",
  ])("finds %s", (value) => {
    expect(looksLikeEmail(value)).toBe(true);
  });

  it.each(["card", "price:0-1000", "@handle", "user@localhost", ""])(
    "passes %s",
    (value) => {
      expect(looksLikeEmail(value)).toBe(false);
    },
  );
});

describe("cleanSearchQuery", () => {
  it("keeps an ordinary query", () => {
    expect(cleanSearchQuery("  invoice   ocr agent ")).toBe(
      "invoice ocr agent",
    );
    expect(cleanSearchQuery("gpt 4 agent 2024 16 gb")).toBe(
      "gpt 4 agent 2024 16 gb",
    );
  });

  it.each([
    ["an email", "agent for jane.doe@example.com", "agent for [email]"],
    ["a handle", "templates by @janedoe", "templates by [email]"],
    ["a phone number", "call +1 (555) 123-4567 now", "call [number] now"],
    ["a local phone number", "555 1234 bot", "[number] bot"],
    ["a card number", "4242 4242 4242 4242", "[number]"],
    ["a card number with dashes", "4242-4242-4242-4242", "[number]"],
    [
      "a link",
      "see https://example.com/reset?token=abc123 please",
      "see [link] please",
    ],
    ["a bare www link", "www.example.com/u/jane", "[link]"],
    ["control characters", "bot\u0000​for\nme", "bot for me"],
  ])("replaces %s", (_, raw, cleaned) => {
    expect(cleanSearchQuery(raw)).toBe(cleaned);
  });

  it("cuts the result to 100 characters after replacing", () => {
    const long = `${"a".repeat(95)} jane@example.com`;
    expect(cleanSearchQuery(long)).toBe(`${"a".repeat(95)} [ema`);
    expect(Array.from(cleanSearchQuery("x".repeat(500)))).toHaveLength(100);
  });

  it("never splits a character outside the Basic Multilingual Plane", () => {
    const cleaned = cleanSearchQuery("🤖".repeat(150));
    expect(Array.from(cleaned)).toHaveLength(100);
    expect(cleaned).toBe("🤖".repeat(100));
  });
});
