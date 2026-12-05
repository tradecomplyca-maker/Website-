import "server-only";

// Field encryption for sensitive columns (P1-13, D-019, D-033): seller legal
// names, addresses, phone numbers, dates of birth, tax ids and DAC7 fields,
// stored OAuth and GitHub App tokens, outbound webhook secrets. Passwords
// and API keys are hashed, never encrypted here.
//
// Server-only twice over: `server-only` fails the build if a Client
// Component imports this, and lint allows imports of it only inside
// src/server, so decryption happens in server code next to the query that
// reads the column.

export {
  blindIndex,
  blindIndexCandidates,
  blindIndexNeedsRotation,
  normalizeForBlindIndex,
  type BlindIndexNormalization,
  type BlindIndexTarget,
} from "./blind-index";
export {
  DecryptionError,
  FieldInputError,
  FieldKeyConfigError,
  type DecryptionFailureReason,
} from "./errors";
export {
  decryptField,
  encryptField,
  needsRotation,
  reencrypt,
  type FieldLocation,
} from "./field";
export { resetFieldKeysForTests } from "./keys";
export {
  reencryptBatch,
  type EncryptedCell,
  type EncryptedColumn,
  type ReencryptBatchResult,
  type ReencryptedCell,
  type ReencryptFailure,
} from "./rotation";
export { REDACTED, SensitiveValue } from "./sensitive-value";
