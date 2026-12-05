import { vi } from "vitest";

import { resetFieldKeysForTests } from "@/server/crypto";

// Made-up field encryption keys for unit tests (P1-13): 32 bytes of one
// repeated value each, never real keys.

/** A 32-byte test key in standard padded base64. */
export function testKey(fill: number): string {
  return Buffer.alloc(32, fill).toString("base64");
}

export const ENCRYPTION_KEY_1 = testKey(0x11);
export const ENCRYPTION_KEY_2 = testKey(0x22);
export const BLIND_INDEX_KEY_1 = testKey(0x33);
export const BLIND_INDEX_KEY_2 = testKey(0x44);

export interface TestKeySettings {
  /** `[id, base64]` pairs for FIELD_ENCRYPTION_KEYS. */
  encryption?: ReadonlyArray<readonly [string, string]>;
  activeKeyId?: string;
  /** `[id, base64]` pairs for FIELD_BLIND_INDEX_KEYS. */
  blindIndex?: ReadonlyArray<readonly [string, string]>;
  activeBlindIndexKeyId?: string;
}

function keyList(pairs: ReadonlyArray<readonly [string, string]>): string {
  return pairs.map(([id, key]) => `${id}:${key}`).join(",");
}

/** The four variables for a key setup; k1 and b1 by default. */
export function keyEnvironment({
  encryption = [["k1", ENCRYPTION_KEY_1]],
  activeKeyId = "k1",
  blindIndex = [["b1", BLIND_INDEX_KEY_1]],
  activeBlindIndexKeyId = "b1",
}: TestKeySettings = {}): Record<string, string> {
  return {
    FIELD_ENCRYPTION_KEYS: keyList(encryption),
    FIELD_ENCRYPTION_ACTIVE_KEY_ID: activeKeyId,
    FIELD_BLIND_INDEX_KEYS: keyList(blindIndex),
    FIELD_BLIND_INDEX_ACTIVE_KEY_ID: activeBlindIndexKeyId,
  };
}

/** Puts a key setup in process.env and drops the cached keys. */
export function useFieldKeys(settings: TestKeySettings = {}): void {
  for (const [name, value] of Object.entries(keyEnvironment(settings))) {
    vi.stubEnv(name, value);
  }
  resetFieldKeysForTests();
}

/** Restores process.env and drops the cached keys; call in afterEach. */
export function clearFieldKeys(): void {
  vi.unstubAllEnvs();
  resetFieldKeysForTests();
}
