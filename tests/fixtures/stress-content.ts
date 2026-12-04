// Stress content for layout tests (P0-18, D-026; docs/UI.md, design review
// checklist): the longest names, the biggest and smallest counts and prices
// a page must fit without overflow at 320 px. Components and pages are
// checked with these in place of typical content. They are test data, never
// shown to users; the dev-only /dev/ui gallery (P0-12) may import them,
// because `.dev.tsx` pages are never part of a production build (D-024).

/** Seller-chosen names of 60 characters each, the length docs/UI.md asks pages to fit. */
export const STRESS_NAMES = {
  /** Wraps between words. */
  spaced: "Enterprise Compliance Assistant for Multi-Region Data Audits",
  /**
   * One word. As a name it truncates with an ellipsis and shows in full on
   * hover and focus; only long words in running text, URLs and hashes wrap
   * (docs/UI.md, layout safety rules).
   */
  unbroken: "AutonomousCustomerSupportOrchestratorWithMultilingualMemoryX",
  /** The widest letters, for the most pixels per character. */
  wide: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
} as const;

/** Tokens that never contain a break opportunity unless the page adds one. */
export const STRESS_TOKENS = {
  /** A seller's link, as pasted into a description or a support field. */
  url: "https://example.com/sellers/northwind-automation-labs/listings/autonomous-customer-support-orchestrator?ref=search&utm_campaign=launch-week",
  /** A file hash, as shown on a listing's security report. */
  sha256:
    "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
} as const;

/** Review counts at both ends: none yet, and five digits. */
export const STRESS_REVIEW_COUNTS = [0, 10_000] as const;

/** A price: an integer in minor units (cents) and a currency, never a float (payments rules). */
export interface Money {
  readonly amountMinor: bigint;
  readonly currency: string;
}

/** Prices at both ends: free, and the highest list price. */
export const STRESS_PRICES: readonly Money[] = [
  { amountMinor: BigInt(0), currency: "USD" },
  { amountMinor: BigInt(9_999_999), currency: "USD" },
];

/** A decimal string such as "-12.34", which Intl.NumberFormat formats exactly. */
function isDecimalString(value: string): value is `${number}` {
  return /^-?\d+(\.\d+)?$/.test(value);
}

/**
 * Formats an amount in minor units for a locale, as the app will. The
 * amount is split into whole and fractional units with integer math and
 * handed to Intl.NumberFormat as a decimal string, so no float ever holds
 * the value. The money helpers in `src/lib` (P1) must format the same way;
 * when they exist, use them here instead.
 */
export function formatMoney(
  { amountMinor, currency }: Money,
  locale = "en-US",
): string {
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 0;
  const negative = amountMinor < BigInt(0);
  const scale = BigInt(10) ** BigInt(digits);
  const absolute = negative ? -amountMinor : amountMinor;
  const whole = absolute / scale;
  const fraction = (absolute % scale).toString().padStart(digits, "0");
  const decimal = `${negative ? "-" : ""}${whole}${digits > 0 ? `.${fraction}` : ""}`;
  if (!isDecimalString(decimal)) {
    throw new Error(`not a decimal amount: ${decimal}`);
  }
  return formatter.format(decimal);
}

/** Formats a count, such as a number of reviews, for a locale. */
export function formatCount(count: number, locale = "en-US"): string {
  return new Intl.NumberFormat(locale).format(count);
}

/** Listings built from the extremes above, for cards, rows and listing pages. */
export const STRESS_LISTINGS = [
  {
    name: STRESS_NAMES.spaced,
    seller: STRESS_NAMES.unbroken,
    reviewCount: 10_000,
    price: { amountMinor: BigInt(9_999_999), currency: "USD" },
  },
  {
    name: STRESS_NAMES.unbroken,
    seller: STRESS_NAMES.wide,
    reviewCount: 0,
    price: { amountMinor: BigInt(0), currency: "USD" },
  },
] as const satisfies readonly {
  name: string;
  seller: string;
  reviewCount: number;
  price: Money;
}[];
