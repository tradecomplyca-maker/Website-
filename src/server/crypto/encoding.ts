import "server-only";

import { FieldInputError } from "./errors";

// Byte encodings shared by the cipher and the blind index (P1-13, D-033).

const BASE64URL_ALPHABET = /^[A-Za-z0-9_-]*$/;
const BASE64_ALPHABET = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * Decodes base64url without padding, or returns null unless the text is the
 * one canonical encoding of its bytes. Node's decoder skips characters it
 * doesn't know and ignores leftover bits, so two different strings could
 * decode to the same bytes; re-encoding and comparing rules that out.
 */
export function decodeCanonicalBase64Url(text: string): Buffer | null {
  if (!BASE64URL_ALPHABET.test(text)) {
    return null;
  }
  const bytes = Buffer.from(text, "base64url");
  return bytes.toString("base64url") === text ? bytes : null;
}

/** Decodes standard, padded base64 (what `openssl rand -base64` prints), canonical only. */
export function decodeCanonicalBase64(text: string): Buffer | null {
  if (text.length % 4 !== 0 || !BASE64_ALPHABET.test(text)) {
    return null;
  }
  const bytes = Buffer.from(text, "base64");
  return bytes.toString("base64") === text ? bytes : null;
}

/**
 * Joins strings so that the result can't be read back two ways: each part
 * is its UTF-8 length as a 4-byte big-endian number followed by its bytes.
 * ("a", "bc") and ("ab", "c") give different bytes, which a plain separator
 * can't promise once a part may contain the separator.
 */
export function encodeLengthPrefixed(parts: readonly string[]): Buffer {
  const chunks: Buffer[] = [];
  for (const part of parts) {
    const bytes = Buffer.from(part, "utf8");
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    chunks.push(length, bytes);
  }
  return Buffer.concat(chunks);
}

/**
 * Throws unless the text is well-formed Unicode. A lone surrogate becomes
 * U+FFFD in UTF-8, so two different strings would encrypt, decrypt or index
 * as the same bytes.
 */
export function assertWellFormed(text: string, what: string): void {
  if (!text.isWellFormed()) {
    throw new FieldInputError(`The ${what} is not well-formed Unicode.`);
  }
}

// Postgres identifiers as our migrations write them: snake_case, at most 63
// bytes (Postgres's limit). The table and column are code constants; this
// catches a caller passing something else, such as user input.
const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;

/** Throws unless the name is a snake_case Postgres identifier. */
export function assertIdentifier(name: string, what: string): void {
  if (typeof name !== "string" || !IDENTIFIER.test(name)) {
    throw new FieldInputError(
      `The ${what} must be a snake_case Postgres identifier of at most 63 characters.`,
    );
  }
}
