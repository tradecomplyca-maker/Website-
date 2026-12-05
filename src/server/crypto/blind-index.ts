import "server-only";

import { createHmac, type KeyObject } from "node:crypto";

import {
  assertIdentifier,
  assertWellFormed,
  decodeCanonicalBase64Url,
  encodeLengthPrefixed,
} from "./encoding";
import { FieldInputError } from "./errors";
import { getFieldKeys, isKeyId } from "./keys";
import { plaintextOf, type SensitiveValue } from "./sensitive-value";

// Blind indexes (P1-13, D-019, D-033): an HMAC-SHA-256 of a normalized value
// under its own key (FIELD_BLIND_INDEX_KEYS), stored next to the encrypted
// column for the few fields that must be found by exact match, such as a
// tax id that may belong to one seller only. It reveals which rows hold
// equal values and nothing else; the encrypted column stays the source of
// truth. The table, column and normalization are part of the HMAC input, so
// the same value in two columns gives two unrelated indexes, and a lookup
// with the wrong normalization matches nothing rather than the wrong rows.
//
// Stored format: v1.<keyId>.<mac>, the 32-byte MAC in unpadded base64url.

const FORMAT_VERSION = "v1";
const MAC_BYTES = 32;
const HMAC_DOMAIN = "ai-market/blind-index";

/**
 * How a value is normalized before hashing. Pick one per column and never
 * change it without re-indexing (it is part of the HMAC input). Every mode
 * starts with Unicode NFKC, so full-width, ligature and composed forms of
 * the same text match.
 *
 * - `exact`: NFKC, leading and trailing whitespace removed. Case and inner
 *   spacing count. For tokens and identifiers whose case matters.
 * - `caseless`: NFKC, trimmed, inner whitespace runs collapsed to one space,
 *   lower-cased (locale-independent), then NFKC again because lower-casing
 *   can leave a decomposed character. For names and addresses.
 * - `compact`: NFKC, every whitespace character and the separators
 *   `-` `.` `/` `(` `)` removed, upper-cased. For tax ids, VAT numbers and
 *   phone numbers, which people type with and without spacing.
 */
export type BlindIndexNormalization = "exact" | "caseless" | "compact";

/** The column a blind index belongs to and how its values are normalized. */
export interface BlindIndexTarget {
  /** The table of the encrypted column. */
  readonly table: string;
  /** The encrypted column the index is for (not the index column itself). */
  readonly column: string;
  readonly normalization: BlindIndexNormalization;
}

const COMPACT_SEPARATORS = /[\s\-./()]/gu;

/** The value as the index sees it. Exported for tests and for showing users what matched. */
export function normalizeForBlindIndex(
  value: string,
  normalization: BlindIndexNormalization,
): string {
  const text = value.normalize("NFKC");
  switch (normalization) {
    case "exact":
      return text.trim();
    case "caseless":
      return text.trim().replace(/\s+/gu, " ").toLowerCase().normalize("NFKC");
    case "compact":
      return text
        .replace(COMPACT_SEPARATORS, "")
        .toUpperCase()
        .normalize("NFKC");
  }
}

function assertTarget(target: BlindIndexTarget): void {
  assertIdentifier(target.table, "table");
  assertIdentifier(target.column, "column");
  const modes: readonly string[] = ["exact", "caseless", "compact"];
  if (!modes.includes(target.normalization)) {
    throw new FieldInputError("Unknown blind index normalization.");
  }
}

/** The normalized plaintext; throws for a value that normalizes to nothing. */
function prepare(
  value: string | SensitiveValue,
  target: BlindIndexTarget,
): string {
  assertTarget(target);
  const plaintext = plaintextOf(value);
  if (typeof plaintext !== "string") {
    throw new FieldInputError("Only text can be indexed.");
  }
  assertWellFormed(plaintext, "value");
  const normalized = normalizeForBlindIndex(plaintext, target.normalization);
  if (normalized === "") {
    // An index of "" would match every other empty value; store NULL instead.
    throw new FieldInputError("An empty value has no blind index.");
  }
  return normalized;
}

function computeIndex(
  normalized: string,
  target: BlindIndexTarget,
  keyId: string,
  key: KeyObject,
): string {
  const mac = createHmac("sha256", key)
    .update(
      encodeLengthPrefixed([
        HMAC_DOMAIN,
        FORMAT_VERSION,
        target.table,
        target.column,
        target.normalization,
        normalized,
      ]),
    )
    .digest("base64url");
  return `${FORMAT_VERSION}.${keyId}.${mac}`;
}

/** The index to store for a value, under the active blind index key. */
export function blindIndex(
  value: string | SensitiveValue,
  target: BlindIndexTarget,
): string {
  const normalized = prepare(value, target);
  const { activeKeyId, keys } = getFieldKeys().blindIndex;
  const key = keys.get(activeKeyId);
  if (key === undefined) {
    // parseFieldKeys guarantees the active key is listed.
    throw new Error("The active blind index key is missing.");
  }
  return computeIndex(normalized, target, activeKeyId, key);
}

/**
 * Every index the value may be stored under: one per listed key, the active
 * key's first. Look rows up with `= ANY(...)` of these while a key rotation
 * is under way; once it is done and the old key is removed, this returns
 * one index again.
 */
export function blindIndexCandidates(
  value: string | SensitiveValue,
  target: BlindIndexTarget,
): string[] {
  const normalized = prepare(value, target);
  const { activeKeyId, keys } = getFieldKeys().blindIndex;
  const active = [...keys].filter(([keyId]) => keyId === activeKeyId);
  const older = [...keys].filter(([keyId]) => keyId !== activeKeyId);
  return [...active, ...older].map(([keyId, key]) =>
    computeIndex(normalized, target, keyId, key),
  );
}

/**
 * Whether a stored index was computed with a key other than the active one,
 * and so needs recomputing from the decrypted value. Throws FieldInputError
 * for text that isn't a blind index.
 */
export function blindIndexNeedsRotation(stored: string): boolean {
  const parts = typeof stored === "string" ? stored.split(".") : [];
  const [version, keyId, macText] = parts;
  if (
    parts.length !== 3 ||
    version !== FORMAT_VERSION ||
    keyId === undefined ||
    !isKeyId(keyId) ||
    macText === undefined ||
    decodeCanonicalBase64Url(macText)?.length !== MAC_BYTES
  ) {
    throw new FieldInputError("The text is not a stored blind index.");
  }
  return keyId !== getFieldKeys().blindIndex.activeKeyId;
}
