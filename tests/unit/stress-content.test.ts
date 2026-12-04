import { describe, expect, it } from "vitest";

import {
  formatCount,
  formatMoney,
  STRESS_LISTINGS,
  STRESS_NAMES,
  STRESS_PRICES,
  STRESS_REVIEW_COUNTS,
  STRESS_TOKENS,
} from "../fixtures/stress-content";

describe("stress content", () => {
  it("has 60-character names with and without spaces", () => {
    for (const name of Object.values(STRESS_NAMES)) {
      expect(name, name).toHaveLength(60);
    }
    expect(STRESS_NAMES.spaced).toContain(" ");
    expect(STRESS_NAMES.unbroken).not.toMatch(/[\s-]/);
    expect(STRESS_NAMES.wide).not.toMatch(/\s/);
  });

  it("has long tokens without a single break opportunity", () => {
    for (const token of Object.values(STRESS_TOKENS)) {
      expect(token.length, token).toBeGreaterThan(60);
      expect(token, token).not.toMatch(/\s/);
    }
    // Reserved example domain (RFC 2606), never a real seller's site.
    expect(new URL(STRESS_TOKENS.url).hostname).toBe("example.com");
  });

  it("covers 0 and 10,000 reviews", () => {
    expect(STRESS_REVIEW_COUNTS.map((count) => formatCount(count))).toEqual([
      "0",
      "10,000",
    ]);
  });

  it("covers $0 and $99,999.99", () => {
    expect(STRESS_PRICES.map((price) => formatMoney(price))).toEqual([
      "$0.00",
      "$99,999.99",
    ]);
  });

  it("builds listings from the extremes", () => {
    expect(
      STRESS_LISTINGS.map((listing) => [
        listing.name.length,
        formatCount(listing.reviewCount),
        formatMoney(listing.price),
      ]),
    ).toEqual([
      [60, "10,000", "$99,999.99"],
      [60, "0", "$0.00"],
    ]);
  });
});

describe("formatMoney", () => {
  it("formats minor units without float math", () => {
    // 2^53 + 1 cents: a float would round it to ...992 cents.
    expect(
      formatMoney({ amountMinor: BigInt("9007199254740993"), currency: "USD" }),
    ).toBe("$90,071,992,547,409.93");
    // 0.1 + 0.2 in floats is 0.30000000000000004.
    expect(formatMoney({ amountMinor: BigInt(30), currency: "USD" })).toBe(
      "$0.30",
    );
  });

  it("uses each currency's number of decimals", () => {
    expect(formatMoney({ amountMinor: BigInt(1_234), currency: "JPY" })).toBe(
      "¥1,234",
    );
    expect(
      formatMoney({ amountMinor: BigInt(1_234_567), currency: "BHD" }),
    ).toBe("BHD\u00a01,234.567");
  });

  it("formats for the locale", () => {
    expect(
      formatMoney({ amountMinor: BigInt(9_999_999), currency: "EUR" }, "de-DE"),
    ).toBe("99.999,99 €");
  });

  it("formats refunds as negative amounts", () => {
    expect(formatMoney({ amountMinor: BigInt(-1_050), currency: "USD" })).toBe(
      "-$10.50",
    );
  });

  it("rejects a currency code that doesn't exist", () => {
    expect(() =>
      formatMoney({ amountMinor: BigInt(100), currency: "DOLLARS" }),
    ).toThrow(RangeError);
  });
});
