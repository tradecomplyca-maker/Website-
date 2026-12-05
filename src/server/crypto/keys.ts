import "server-only";

import { createSecretKey, type KeyObject } from "node:crypto";

import { decodeCanonicalBase64 } from "./encoding";
import { FieldKeyConfigError } from "./errors";

// Keys for field encryption and blind indexes (P1-13, D-019, D-033), read
// only from the server's environment.
//
// Format, the same for both key sets:
//   FIELD_ENCRYPTION_KEYS=k2:<base64>,k1:<base64>
//   FIELD_ENCRYPTION_ACTIVE_KEY_ID=k2
//   FIELD_BLIND_INDEX_KEYS=b1:<base64>
//   FIELD_BLIND_INDEX_ACTIVE_KEY_ID=b1
// Each entry is a key id, a colon and 32 random bytes in standard padded
// base64 (`openssl rand -base64 32`). The active id is the one new values
// use; the others stay listed so older values still decrypt (or older
// indexes still match) until the re-encrypt job has moved them.
//
// Errors name the variable, the entry's position or a key id that already
// passed validation, never anything that could be key material.

export const KEY_BYTES = 32;

/** 1 to 32 characters: lower-case letters, digits, `_` and `-`; no `.`, which separates stored parts. */
const KEY_ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;

/** A set of keys, one of them used for new values. */
export interface KeyRing {
  readonly activeKeyId: string;
  /** Node KeyObjects: they print as `SecretKeyObject { ... }`, never their bytes. */
  readonly keys: ReadonlyMap<string, KeyObject>;
}

export interface FieldKeys {
  readonly encryption: KeyRing;
  readonly blindIndex: KeyRing;
}

/** The environment variables one key set is read from. */
interface KeyRingVariables {
  readonly keys: string;
  readonly activeKeyId: string;
}

export const ENCRYPTION_KEY_VARIABLES: KeyRingVariables = {
  keys: "FIELD_ENCRYPTION_KEYS",
  activeKeyId: "FIELD_ENCRYPTION_ACTIVE_KEY_ID",
};

export const BLIND_INDEX_KEY_VARIABLES: KeyRingVariables = {
  keys: "FIELD_BLIND_INDEX_KEYS",
  activeKeyId: "FIELD_BLIND_INDEX_ACTIVE_KEY_ID",
};

export type KeyEnvironment = Readonly<Record<string, string | undefined>>;

/** True for a key id this module accepts. */
export function isKeyId(text: string): boolean {
  return KEY_ID.test(text);
}

/** One `id:base64` entry, checked; `position` counts from 1 for the message. */
function parseKeyEntry(
  entry: string,
  variable: string,
  position: number,
): [string, KeyObject] {
  const colon = entry.indexOf(":");
  if (colon === -1) {
    throw new FieldKeyConfigError(
      `${variable} entry ${position} is not a key id and a base64 key separated by a colon.`,
    );
  }
  const id = entry.slice(0, colon);
  if (!isKeyId(id)) {
    throw new FieldKeyConfigError(
      `${variable} entry ${position} has an invalid key id: use 1 to 32 lower-case letters, digits, "_" or "-".`,
    );
  }
  const bytes = decodeCanonicalBase64(entry.slice(colon + 1));
  if (bytes === null) {
    throw new FieldKeyConfigError(
      `${variable} key ${id} is not canonical, padded base64.`,
    );
  }
  try {
    if (bytes.length !== KEY_BYTES) {
      throw new FieldKeyConfigError(
        `${variable} key ${id} must be exactly ${KEY_BYTES} bytes.`,
      );
    }
    return [id, createSecretKey(bytes)];
  } finally {
    // createSecretKey copies the bytes; don't leave a second copy around.
    bytes.fill(0);
  }
}

function parseKeyList(
  raw: string | undefined,
  variable: string,
): Map<string, KeyObject> {
  if (raw === undefined || raw.trim() === "") {
    throw new FieldKeyConfigError(`${variable} is not set.`);
  }
  const keys = new Map<string, KeyObject>();
  for (const [index, rawEntry] of raw.split(",").entries()) {
    const entry = rawEntry.trim();
    if (entry === "") {
      throw new FieldKeyConfigError(`${variable} entry ${index + 1} is empty.`);
    }
    const [id, key] = parseKeyEntry(entry, variable, index + 1);
    if (keys.has(id)) {
      throw new FieldKeyConfigError(`${variable} lists key id ${id} twice.`);
    }
    for (const [otherId, other] of keys) {
      // The same key under a new id is a rotation that changes nothing.
      if (other.equals(key)) {
        throw new FieldKeyConfigError(
          `${variable} keys ${otherId} and ${id} are the same key.`,
        );
      }
    }
    keys.set(id, key);
  }
  return keys;
}

function parseKeyRing(
  environment: KeyEnvironment,
  variables: KeyRingVariables,
): KeyRing {
  const keys = parseKeyList(environment[variables.keys], variables.keys);
  const activeKeyId = environment[variables.activeKeyId]?.trim() ?? "";
  if (activeKeyId === "") {
    throw new FieldKeyConfigError(`${variables.activeKeyId} is not set.`);
  }
  if (!isKeyId(activeKeyId) || !keys.has(activeKeyId)) {
    throw new FieldKeyConfigError(
      `${variables.activeKeyId} must be one of the key ids in ${variables.keys}.`,
    );
  }
  return { activeKeyId, keys };
}

/**
 * Reads and checks both key sets. Pure apart from building KeyObjects, so
 * tests pass their own environment. Throws FieldKeyConfigError when any
 * setting is missing or invalid, or when a blind index key is also an
 * encryption key: the two must stay independent, so that the index key,
 * which runs on every search, can't decrypt anything.
 */
export function parseFieldKeys(environment: KeyEnvironment): FieldKeys {
  const encryption = parseKeyRing(environment, ENCRYPTION_KEY_VARIABLES);
  const blindIndex = parseKeyRing(environment, BLIND_INDEX_KEY_VARIABLES);
  for (const indexKey of blindIndex.keys.values()) {
    for (const encryptionKey of encryption.keys.values()) {
      if (indexKey.equals(encryptionKey)) {
        throw new FieldKeyConfigError(
          `${BLIND_INDEX_KEY_VARIABLES.keys} must not reuse a key from ${ENCRYPTION_KEY_VARIABLES.keys}.`,
        );
      }
    }
  }
  return { encryption, blindIndex };
}

let cachedKeys: FieldKeys | null = null;

/**
 * The keys from process.env, parsed on first use and then cached. Not read
 * when the module loads, so the build and pages that never touch encrypted
 * fields don't need the keys; a missing or invalid setting fails the first
 * call that does, and every call after it, until it is fixed.
 */
export function getFieldKeys(): FieldKeys {
  cachedKeys ??= parseFieldKeys(process.env);
  return cachedKeys;
}

/** Forgets the cached keys, so a test can change the environment. */
export function resetFieldKeysForTests(): void {
  cachedKeys = null;
}
