import "server-only";

// The errors field encryption throws (P1-13, D-019, D-033). None of them
// carries a plaintext, a key, a ciphertext or the cause Node's crypto threw:
// their messages are fixed text or name only an environment variable, an
// entry's position or a key id, so a caught error is safe to report to
// Sentry and to log.

/** Why a stored value couldn't be decrypted. Safe to log and to count. */
export type DecryptionFailureReason =
  /** Not a value this module wrote: wrong shape, version, encoding or lengths. */
  | "malformed"
  /** Written with a key id that FIELD_ENCRYPTION_KEYS no longer lists. */
  | "unknown-key"
  /** The key, nonce, ciphertext, tag or associated data doesn't match. */
  | "authentication-failed";

/**
 * A stored value didn't decrypt. Deliberately generic: the reason is a code,
 * never the value itself, and no underlying error is attached as a cause.
 */
export class DecryptionError extends Error {
  override readonly name = "DecryptionError";
  readonly reason: DecryptionFailureReason;

  constructor(reason: DecryptionFailureReason) {
    super("The encrypted field could not be decrypted.");
    this.reason = reason;
  }
}

/**
 * FIELD_ENCRYPTION_KEYS, FIELD_BLIND_INDEX_KEYS or their active key ids are
 * missing or invalid. Encryption fails closed until they are fixed.
 */
export class FieldKeyConfigError extends Error {
  override readonly name = "FieldKeyConfigError";
}

/**
 * The calling code passed something this module refuses: a table or column
 * that isn't a Postgres identifier, an empty row id, text that isn't
 * well-formed Unicode, a value over the size limit, or a value that
 * normalizes to nothing for a blind index. A bug in the caller, not bad data.
 */
export class FieldInputError extends Error {
  override readonly name = "FieldInputError";
}
