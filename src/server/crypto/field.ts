import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type KeyObject,
} from "node:crypto";

import {
  assertIdentifier,
  assertWellFormed,
  decodeCanonicalBase64Url,
  encodeLengthPrefixed,
} from "./encoding";
import { DecryptionError, FieldInputError } from "./errors";
import { getFieldKeys, isKeyId } from "./keys";
import { plaintextOf, SensitiveValue } from "./sensitive-value";

// Field encryption (P1-13, D-019, D-033): AES-256-GCM from Node's built-in
// crypto, a fresh random 96-bit nonce for every value, and the format
// version, key id, table, column and row id bound as associated data, so a
// value copied to another row or column, or relabelled with another key id,
// fails to decrypt instead of decrypting in the wrong place.
//
// Stored format, one text column:
//   v1.<keyId>.<nonce>.<ciphertext>.<tag>
// with the nonce (12 bytes), ciphertext and tag (16 bytes) in unpadded
// base64url. Nothing else is accepted when reading it back.

export const FORMAT_VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
export const NONCE_BYTES = 12;
export const TAG_BYTES = 16;
/** Sensitive fields are short: names, addresses, tax ids, tokens. Files never go here. */
export const MAX_PLAINTEXT_BYTES = 64 * 1024;
/** Separates the associated data of field values from any other use of these keys. */
const AAD_DOMAIN = "ai-market/field-encryption";

/** Where an encrypted value lives. Bound into the ciphertext. */
export interface FieldLocation {
  /** The table, as in the migration: `seller_tax_details`. */
  readonly table: string;
  /** The column the encrypted value is stored in. */
  readonly column: string;
  /** The row's primary key as text. It must exist before encrypting. */
  readonly rowId: string;
}

interface Envelope {
  readonly keyId: string;
  readonly nonce: Buffer;
  readonly ciphertext: Buffer;
  readonly tag: Buffer;
}

// The longest stored value a 64 KiB plaintext can produce, so a huge string
// is rejected before any decoding.
const MAX_STORED_LENGTH =
  FORMAT_VERSION.length +
  32 + // the longest key id
  Math.ceil((NONCE_BYTES * 4) / 3) +
  Math.ceil((MAX_PLAINTEXT_BYTES * 4) / 3) +
  Math.ceil((TAG_BYTES * 4) / 3) +
  4; // the four dots

function assertLocation(location: FieldLocation): void {
  assertIdentifier(location.table, "table");
  assertIdentifier(location.column, "column");
  const { rowId } = location;
  if (typeof rowId !== "string" || rowId === "" || rowId.length > 256) {
    throw new FieldInputError(
      "The row id must be a non-empty string of at most 256 characters.",
    );
  }
  assertWellFormed(rowId, "row id");
}

function associatedData(keyId: string, location: FieldLocation): Buffer {
  return encodeLengthPrefixed([
    AAD_DOMAIN,
    FORMAT_VERSION,
    keyId,
    location.table,
    location.column,
    location.rowId,
  ]);
}

function formatEnvelope(envelope: Envelope): string {
  return [
    FORMAT_VERSION,
    envelope.keyId,
    envelope.nonce.toString("base64url"),
    envelope.ciphertext.toString("base64url"),
    envelope.tag.toString("base64url"),
  ].join(".");
}

/** The parts of a stored value, or null unless it is exactly the format above. */
function parseEnvelope(stored: unknown): Envelope | null {
  if (typeof stored !== "string" || stored.length > MAX_STORED_LENGTH) {
    return null;
  }
  const parts = stored.split(".");
  if (parts.length !== 5) {
    return null;
  }
  // Five parts are there; the defaults only satisfy the type checker.
  const [
    version = "",
    keyId = "",
    nonceText = "",
    ciphertextText = "",
    tagText = "",
  ] = parts;
  if (version !== FORMAT_VERSION || !isKeyId(keyId)) {
    return null;
  }
  const nonce = decodeCanonicalBase64Url(nonceText);
  const ciphertext = decodeCanonicalBase64Url(ciphertextText);
  const tag = decodeCanonicalBase64Url(tagText);
  if (
    nonce?.length !== NONCE_BYTES ||
    tag?.length !== TAG_BYTES ||
    ciphertext === null ||
    ciphertext.length > MAX_PLAINTEXT_BYTES
  ) {
    return null;
  }
  return { keyId, nonce, ciphertext, tag };
}

function seal(
  plaintext: string,
  keyId: string,
  key: KeyObject,
  location: FieldLocation,
): string {
  const bytes = Buffer.from(plaintext, "utf8");
  try {
    if (bytes.length > MAX_PLAINTEXT_BYTES) {
      throw new FieldInputError(
        `The value is longer than ${MAX_PLAINTEXT_BYTES} bytes.`,
      );
    }
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, nonce, {
      authTagLength: TAG_BYTES,
    });
    cipher.setAAD(associatedData(keyId, location));
    const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
    return formatEnvelope({
      keyId,
      nonce,
      ciphertext,
      tag: cipher.getAuthTag(),
    });
  } finally {
    bytes.fill(0);
  }
}

/**
 * Encrypts a value for one column of one row with the active key. Every
 * call uses a new nonce, so the same value encrypts differently each time;
 * search it through a blind index (./blind-index.ts), never by ciphertext.
 */
export function encryptField(
  value: string | SensitiveValue,
  location: FieldLocation,
): string {
  assertLocation(location);
  const plaintext = plaintextOf(value);
  if (typeof plaintext !== "string") {
    throw new FieldInputError("Only text can be encrypted.");
  }
  assertWellFormed(plaintext, "value");
  const { encryption } = getFieldKeys();
  const key = encryption.keys.get(encryption.activeKeyId);
  if (key === undefined) {
    // parseFieldKeys guarantees the active key is listed.
    throw new Error("The active field encryption key is missing.");
  }
  return seal(plaintext, encryption.activeKeyId, key, location);
}

// Strict: a decrypted value that isn't valid UTF-8 was never written by
// encryptField, whatever the tag says.
const utf8 = new TextDecoder("utf-8", { fatal: true });

/**
 * Decrypts a stored value for the row and column it was written for. The
 * result is a SensitiveValue that prints as `[redacted]`; call `reveal()`
 * only where the plaintext is needed. Throws DecryptionError for anything
 * that isn't an intact value for this location under a listed key.
 */
export function decryptField(
  stored: string,
  location: FieldLocation,
): SensitiveValue {
  assertLocation(location);
  const keys = getFieldKeys().encryption.keys;
  const envelope = parseEnvelope(stored);
  if (envelope === null) {
    throw new DecryptionError("malformed");
  }
  const key = keys.get(envelope.keyId);
  if (key === undefined) {
    throw new DecryptionError("unknown-key");
  }
  let plaintext: Buffer;
  try {
    const decipher = createDecipheriv(ALGORITHM, key, envelope.nonce, {
      authTagLength: TAG_BYTES,
    });
    decipher.setAAD(associatedData(envelope.keyId, location));
    decipher.setAuthTag(envelope.tag);
    plaintext = Buffer.concat([
      decipher.update(envelope.ciphertext),
      decipher.final(),
    ]);
  } catch {
    // Node's error says nothing useful and must not travel further.
    throw new DecryptionError("authentication-failed");
  }
  try {
    return new SensitiveValue(utf8.decode(plaintext));
  } catch {
    throw new DecryptionError("malformed");
  } finally {
    plaintext.fill(0);
  }
}

/**
 * Whether a stored value was written with a key other than the active one,
 * including a key that is no longer listed. Throws DecryptionError for a
 * value that isn't in the stored format.
 */
export function needsRotation(stored: string): boolean {
  const envelope = parseEnvelope(stored);
  if (envelope === null) {
    throw new DecryptionError("malformed");
  }
  return envelope.keyId !== getFieldKeys().encryption.activeKeyId;
}

/**
 * The stored value under the active key: decrypted with its old key and
 * encrypted again, for the same location, with a new nonce. A value already
 * under the active key comes back unchanged, so running it twice is the
 * same as running it once.
 */
export function reencrypt(stored: string, location: FieldLocation): string {
  if (!needsRotation(stored)) {
    // Still authenticate it, so a tampered value never passes as current.
    decryptField(stored, location);
    return stored;
  }
  return encryptField(decryptField(stored, location), location);
}
