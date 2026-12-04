// Initials for the Avatar component when a person or seller has no picture.

const GRAPHEMES = new Intl.Segmenter("en", { granularity: "grapheme" });
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

/** The first letter or digit of a word as a whole character (é, not e + accent), if it has one. */
function firstLetter(word: string): string | undefined {
  for (const { segment } of GRAPHEMES.segment(word)) {
    if (LETTER_OR_NUMBER.test(segment)) return segment;
  }
  return undefined;
}

/**
 * Up to two initials: the first letters of the first and the last word,
 * upper-cased, so "Ada Lovelace King" is "AK" and "northwind" is "N".
 * Punctuation is skipped ("(Ada) Lovelace" is "AL"), accented and non-Latin
 * letters are kept whole, and a name with no letter or digit at all gives
 * its first character, so the avatar is never blank for a non-empty name.
 * Upper-casing doesn't depend on the locale, so the server and the browser
 * always agree.
 */
export function initialsOf(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/u)
    .map(firstLetter)
    .filter((letter): letter is string => letter !== undefined);

  const first = letters[0];
  if (first === undefined) {
    const [character] = GRAPHEMES.segment(name.trim());
    return character?.segment ?? "";
  }
  const last = letters.length > 1 ? letters[letters.length - 1] : "";
  return `${first}${last}`.toUpperCase();
}
