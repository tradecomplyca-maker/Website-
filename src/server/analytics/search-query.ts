import "server-only";

// Search text is the one free-text property analytics sends (P10-07,
// D-034). People paste all sorts of things into a search box, so the text
// is cleaned before it leaves our server: anything that could reach a
// person is replaced with a placeholder, then the result is cut to the
// length docs/EVENTS.md allows. Replacing comes first so a cut can never
// leave half an email address behind.

/** The longest query sent, in characters (docs/EVENTS.md). */
export const SEARCH_QUERY_MAX_LENGTH = 100;

/** Links can carry tokens, invitation codes and personal paths. */
const LINK = /\b(?:https?:\/\/|www\.)\S*/gi;

/** Anything with an @: email addresses and social handles. */
const AT_SIGN = /\S*@\S*/g;

/**
 * Seven or more digits, alone or split by spaces, dots, dashes, brackets
 * or a plus sign: phone numbers, card numbers, account and order numbers.
 * Shorter numbers ("gpt 4", "2024", "16 gb") are normal search terms.
 */
const LONG_NUMBER = /[+(]?\d(?:[\s().+-]*\d){6,}/g;

/** Control and formatting characters, which only hide what the text says. */
const CONTROL = /[\p{Cc}\p{Cf}]/gu;

export const REDACTED_LINK = "[link]";
export const REDACTED_AT = "[email]";
export const REDACTED_NUMBER = "[number]";

/** The query as analytics stores it: no links, emails, handles or long numbers, at most 100 characters. */
export function cleanSearchQuery(raw: string): string {
  const cleaned = raw
    .replace(CONTROL, " ")
    .replace(LINK, REDACTED_LINK)
    .replace(AT_SIGN, REDACTED_AT)
    .replace(LONG_NUMBER, REDACTED_NUMBER)
    .replace(/\s+/g, " ")
    .trim();
  // Count code points, not UTF-16 units, so the cut never splits an emoji
  // or another character outside the Basic Multilingual Plane.
  const characters = Array.from(cleaned);
  return characters.length > SEARCH_QUERY_MAX_LENGTH
    ? characters.slice(0, SEARCH_QUERY_MAX_LENGTH).join("").trimEnd()
    : cleaned;
}
