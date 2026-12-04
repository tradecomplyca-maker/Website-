// Amounts of money in minor units (cents for USD), formatted for people
// (P0-12b, D-028). Prices are integers in minor units everywhere
// (.claude/rules/payments.md); the price range Slider works in cents and
// shows its values with these. Each amount is split into whole and
// fractional units with integer math and handed to Intl.NumberFormat as a
// decimal string, so no float ever holds the value, the same way as
// formatMoney() in tests/fixtures/stress-content.ts. The money helpers P1
// adds in src/lib/money must produce the same strings; when they exist,
// these become thin wrappers around them. Pure functions.

/** Throws unless `amount` is a whole number of minor units that a JavaScript number holds exactly. */
export function assertMinorUnits(amount: number, description: string): void {
  if (!Number.isSafeInteger(amount)) {
    throw new Error(
      `${description} must be a whole number of minor units (cents), not ${amount}.`,
    );
  }
}

function currencyFormatter(
  currency: string,
  locale: string | undefined,
): Intl.NumberFormat {
  return new Intl.NumberFormat(locale, { style: "currency", currency });
}

/** A decimal string such as "-12.34", which Intl.NumberFormat formats exactly. */
function isDecimalString(value: string): value is `${number}` {
  return /^-?\d+(\.\d+)?$/.test(value);
}

/** The amount as an exact decimal string in major units, such as "-12.34" for -1234 cents in USD. */
function toDecimalString(
  amountMinor: bigint,
  fractionDigits: number,
): `${number}` {
  const negative = amountMinor < BigInt(0);
  const scale = BigInt(10) ** BigInt(fractionDigits);
  const absolute = negative ? -amountMinor : amountMinor;
  const whole = absolute / scale;
  const fraction = (absolute % scale).toString().padStart(fractionDigits, "0");
  const decimal = `${negative ? "-" : ""}${whole}${fractionDigits > 0 ? `.${fraction}` : ""}`;
  if (!isDecimalString(decimal)) {
    throw new Error(`not a decimal amount: ${decimal}`);
  }
  return decimal;
}

function toBigInt(amountMinor: number | bigint): bigint {
  if (typeof amountMinor === "bigint") return amountMinor;
  assertMinorUnits(amountMinor, "The amount");
  return BigInt(amountMinor);
}

/**
 * Formats an amount in minor units for a locale: 9_999_999 cents in USD is
 * "$99,999.99" in `en-US`. Each currency gets its own fraction digits
 * (JPY 0, BHD 3), so 1234 minor units of JPY is "¥1,234".
 */
export function formatMinorUnits(
  amountMinor: number | bigint,
  currency: string,
  locale?: string,
): string {
  const formatter = currencyFormatter(currency, locale);
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 0;
  return formatter.format(toDecimalString(toBigInt(amountMinor), digits));
}

/**
 * Formats a range of amounts in minor units the way the locale writes
 * ranges, such as "$10.00 – $250.00" in `en-US`.
 */
export function formatMinorUnitsRange(
  startMinor: number | bigint,
  endMinor: number | bigint,
  currency: string,
  locale?: string,
): string {
  const formatter = currencyFormatter(currency, locale);
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 0;
  return formatter.formatRange(
    toDecimalString(toBigInt(startMinor), digits),
    toDecimalString(toBigInt(endMinor), digits),
  );
}
