import { afterEach, describe, expect, it, vi } from "vitest";

import { encryptField, FieldKeyConfigError } from "@/server/crypto";
import { getFieldKeys, parseFieldKeys } from "@/server/crypto/keys";

import {
  BLIND_INDEX_KEY_1,
  clearFieldKeys,
  ENCRYPTION_KEY_1,
  ENCRYPTION_KEY_2,
  keyEnvironment,
  testKey,
  useFieldKeys,
} from "./support/field-keys";

afterEach(clearFieldKeys);

/** The error parseFieldKeys throws for an environment, or null. */
function configError(
  environment: Record<string, string | undefined>,
): FieldKeyConfigError | null {
  try {
    parseFieldKeys(environment);
    return null;
  } catch (error) {
    if (error instanceof FieldKeyConfigError) {
      return error;
    }
    throw error;
  }
}

describe("parseFieldKeys", () => {
  it("reads both key sets with their active ids", () => {
    const keys = parseFieldKeys(
      keyEnvironment({
        encryption: [
          ["k2", ENCRYPTION_KEY_2],
          ["k1", ENCRYPTION_KEY_1],
        ],
        activeKeyId: "k2",
      }),
    );
    expect(keys.encryption.activeKeyId).toBe("k2");
    expect([...keys.encryption.keys.keys()]).toEqual(["k2", "k1"]);
    expect(keys.blindIndex.activeKeyId).toBe("b1");
    expect(keys.encryption.keys.get("k1")?.symmetricKeySize).toBe(32);
  });

  it("allows spaces around entries and ids, as an env file might add", () => {
    const environment = keyEnvironment();
    const keys = parseFieldKeys({
      ...environment,
      FIELD_ENCRYPTION_KEYS: ` k1:${ENCRYPTION_KEY_1} , k2:${ENCRYPTION_KEY_2}\n`,
      FIELD_ENCRYPTION_ACTIVE_KEY_ID: " k1 ",
    });
    expect([...keys.encryption.keys.keys()]).toEqual(["k1", "k2"]);
    expect(keys.encryption.activeKeyId).toBe("k1");
  });

  const rejected: ReadonlyArray<
    [string, Record<string, string | undefined>, RegExp]
  > = [
    [
      "missing keys",
      { ...keyEnvironment(), FIELD_ENCRYPTION_KEYS: undefined },
      /FIELD_ENCRYPTION_KEYS is not set/,
    ],
    [
      "empty keys",
      { ...keyEnvironment(), FIELD_ENCRYPTION_KEYS: "  " },
      /FIELD_ENCRYPTION_KEYS is not set/,
    ],
    [
      "missing blind index keys",
      { ...keyEnvironment(), FIELD_BLIND_INDEX_KEYS: undefined },
      /FIELD_BLIND_INDEX_KEYS is not set/,
    ],
    [
      "a missing active key id",
      { ...keyEnvironment(), FIELD_ENCRYPTION_ACTIVE_KEY_ID: undefined },
      /FIELD_ENCRYPTION_ACTIVE_KEY_ID is not set/,
    ],
    [
      "an active key id that isn't listed",
      keyEnvironment({ activeKeyId: "k9" }),
      /must be one of the key ids/,
    ],
    [
      "an active blind index key id that isn't listed",
      keyEnvironment({ activeBlindIndexKeyId: "k1" }),
      /FIELD_BLIND_INDEX_ACTIVE_KEY_ID must be one of/,
    ],
    [
      "an empty entry",
      { ...keyEnvironment(), FIELD_ENCRYPTION_KEYS: `k1:${ENCRYPTION_KEY_1},` },
      /entry 2 is empty/,
    ],
    [
      "an entry without a colon",
      { ...keyEnvironment(), FIELD_ENCRYPTION_KEYS: ENCRYPTION_KEY_1 },
      /entry 1 is not a key id and a base64 key/,
    ],
    [
      "an upper-case key id",
      keyEnvironment({ encryption: [["K1", ENCRYPTION_KEY_1]] }),
      /entry 1 has an invalid key id/,
    ],
    [
      "a key id with a dot",
      keyEnvironment({ encryption: [["k.1", ENCRYPTION_KEY_1]] }),
      /invalid key id/,
    ],
    [
      "a key id over 32 characters",
      keyEnvironment({ encryption: [["k".repeat(33), ENCRYPTION_KEY_1]] }),
      /invalid key id/,
    ],
    [
      "a key without padding",
      keyEnvironment({ encryption: [["k1", ENCRYPTION_KEY_1.slice(0, -1)]] }),
      /not canonical, padded base64/,
    ],
    [
      "a base64url key",
      keyEnvironment({
        encryption: [["k1", Buffer.alloc(32, 0xfb).toString("base64url")]],
      }),
      /not canonical, padded base64/,
    ],
    [
      "a key with unused bits set",
      // "...ERE=" is the canonical end of 32 bytes of 0x11; "...ERF="
      // decodes to the same bytes, which Node's decoder accepts.
      keyEnvironment({
        encryption: [["k1", `${ENCRYPTION_KEY_1.slice(0, -2)}F=`]],
      }),
      /not canonical, padded base64/,
    ],
    [
      "a 31-byte key",
      keyEnvironment({
        encryption: [["k1", Buffer.alloc(31, 1).toString("base64")]],
      }),
      /exactly 32 bytes/,
    ],
    [
      "a 33-byte key",
      keyEnvironment({
        encryption: [["k1", Buffer.alloc(33, 1).toString("base64")]],
      }),
      /exactly 32 bytes/,
    ],
    [
      "a key id listed twice",
      keyEnvironment({
        encryption: [
          ["k1", ENCRYPTION_KEY_1],
          ["k1", ENCRYPTION_KEY_2],
        ],
      }),
      /lists key id k1 twice/,
    ],
    [
      "one key under two ids",
      keyEnvironment({
        encryption: [
          ["k1", ENCRYPTION_KEY_1],
          ["k2", ENCRYPTION_KEY_1],
        ],
      }),
      /keys k1 and k2 are the same key/,
    ],
    [
      "a blind index key that is also an encryption key",
      keyEnvironment({ blindIndex: [["b1", ENCRYPTION_KEY_1]] }),
      /must not reuse a key/,
    ],
  ];

  it.each(rejected)("rejects %s", (_, environment, message) => {
    const error = configError(environment);
    expect(error).toBeInstanceOf(FieldKeyConfigError);
    expect(error?.message).toMatch(message);
  });

  it("never puts key material in an error message", () => {
    const secretLooking = testKey(0x5a);
    const cases = [
      { ...keyEnvironment(), FIELD_ENCRYPTION_KEYS: secretLooking },
      { ...keyEnvironment(), FIELD_ENCRYPTION_KEYS: `${secretLooking}:k1` },
      keyEnvironment({ encryption: [["k1", secretLooking.slice(1)]] }),
      keyEnvironment({ encryption: [["k1", `${secretLooking}AAAA`]] }),
      keyEnvironment({ blindIndex: [["b1", ENCRYPTION_KEY_1]] }),
    ];
    for (const environment of cases) {
      const message = configError(environment)?.message ?? "";
      expect(message).not.toBe("");
      expect(message).not.toContain(secretLooking.slice(0, 16));
      expect(message).not.toContain(ENCRYPTION_KEY_1.slice(0, 16));
    }
  });

  it("keeps keys as KeyObjects that never print their bytes", async () => {
    const { inspect } = await import("node:util");
    const keys = parseFieldKeys(keyEnvironment());
    const printed = inspect(keys, { depth: 10 }) + JSON.stringify(keys);
    expect(printed).not.toContain(ENCRYPTION_KEY_1.slice(0, 16));
    expect(printed).not.toContain(BLIND_INDEX_KEY_1.slice(0, 16));
    expect(printed).not.toContain(
      Buffer.alloc(32, 0x11).toString("hex").slice(0, 16),
    );
  });
});

describe("getFieldKeys", () => {
  it("fails closed when the keys aren't set", () => {
    vi.stubEnv("FIELD_ENCRYPTION_KEYS", "");
    expect(() =>
      encryptField("x", { table: "sellers", column: "phone", rowId: "1" }),
    ).toThrow(FieldKeyConfigError);
  });

  it("parses once, caches, and re-reads after a reset", () => {
    useFieldKeys();
    const first = getFieldKeys();
    vi.stubEnv("FIELD_ENCRYPTION_ACTIVE_KEY_ID", "k9");
    expect(getFieldKeys()).toBe(first);

    useFieldKeys({
      encryption: [
        ["k1", ENCRYPTION_KEY_1],
        ["k2", ENCRYPTION_KEY_2],
      ],
      activeKeyId: "k2",
    });
    expect(getFieldKeys()).not.toBe(first);
    expect(getFieldKeys().encryption.activeKeyId).toBe("k2");
  });
});
