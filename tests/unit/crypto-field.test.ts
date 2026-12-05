import { createDecipheriv } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  DecryptionError,
  decryptField,
  encryptField,
  FieldInputError,
  needsRotation,
  reencrypt,
  SensitiveValue,
  type DecryptionFailureReason,
  type FieldLocation,
} from "@/server/crypto";
import { encodeLengthPrefixed } from "@/server/crypto/encoding";
import { MAX_PLAINTEXT_BYTES } from "@/server/crypto/field";

import {
  clearFieldKeys,
  ENCRYPTION_KEY_1,
  ENCRYPTION_KEY_2,
  useFieldKeys,
} from "./support/field-keys";

const LOCATION: FieldLocation = {
  table: "seller_profiles",
  column: "legal_name",
  rowId: "6f1c2b9e-0d4a-4c1e-9a77-3b5e2f8d1c40",
};
const PLAINTEXT = "Jane Q. Seller";

// Written by this module with ENCRYPTION_KEY_1 as k1 when the format was
// set (P1-13). If this stops decrypting, values already in the database
// would too.
const KNOWN_VALUE =
  "v1.k1.vEhliZkOE3M-2kX6.3-3qXXEhVqxFaunknuw.w4LwFcHh6J0z_fiG4pGGMg";

beforeEach(() => useFieldKeys());
afterEach(clearFieldKeys);

/** The reason decryptField fails with, or null when it succeeds. */
function failureOf(
  stored: string,
  location: FieldLocation = LOCATION,
): DecryptionFailureReason | null {
  try {
    decryptField(stored, location);
    return null;
  } catch (error) {
    if (error instanceof DecryptionError) {
      return error.reason;
    }
    throw error;
  }
}

/** The stored value with one part replaced. */
function withPart(stored: string, index: number, part: string): string {
  const parts = stored.split(".");
  parts[index] = part;
  return parts.join(".");
}

/** The stored value with one bit flipped in a base64url part. */
function flipBit(stored: string, index: number, byte = 0): string {
  const bytes = Buffer.from(stored.split(".")[index] ?? "", "base64url");
  bytes[byte] = (bytes[byte] ?? 0) ^ 0x01;
  return withPart(stored, index, bytes.toString("base64url"));
}

const BASE64URL =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** The same bytes, written with an unused low bit of the last character set. */
function withUnusedBitSet(part: string): string {
  const last = BASE64URL.indexOf(part.slice(-1));
  return `${part.slice(0, -1)}${BASE64URL[last | 1] ?? ""}`;
}

describe("encryptField and decryptField", () => {
  it("round-trips a value as a SensitiveValue", () => {
    const stored = encryptField(PLAINTEXT, LOCATION);
    const decrypted = decryptField(stored, LOCATION);
    expect(decrypted).toBeInstanceOf(SensitiveValue);
    expect(decrypted.reveal()).toBe(PLAINTEXT);
  });

  it.each([
    ["an empty string", ""],
    ["non-ASCII text", "Zoë Ångström-Øster 東京都 🚀"],
    ["the largest allowed value", "x".repeat(MAX_PLAINTEXT_BYTES)],
  ])("round-trips %s", (_, value) => {
    const stored = encryptField(value, LOCATION);
    expect(decryptField(stored, LOCATION).reveal()).toBe(value);
  });

  it("accepts a SensitiveValue as input", () => {
    const stored = encryptField(new SensitiveValue(PLAINTEXT), LOCATION);
    expect(decryptField(stored, LOCATION).reveal()).toBe(PLAINTEXT);
  });

  it("writes the versioned format with the key id and a 96-bit nonce", () => {
    const stored = encryptField(PLAINTEXT, LOCATION);
    expect(stored).toMatch(
      /^v1\.k1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]{22}$/,
    );
    expect(stored).not.toContain(PLAINTEXT);
  });

  it("uses a new nonce every time", () => {
    const values = new Set(
      Array.from({ length: 50 }, () => encryptField(PLAINTEXT, LOCATION)),
    );
    const nonces = new Set([...values].map((value) => value.split(".")[2]));
    expect(values.size).toBe(50);
    expect(nonces.size).toBe(50);
  });

  it("still decrypts a value written when the format was set", () => {
    expect(decryptField(KNOWN_VALUE, LOCATION).reveal()).toBe(PLAINTEXT);
  });

  it("is AES-256-GCM over the documented associated data", () => {
    // An independent decryption with Node's crypto, so the format and the
    // associated data stay what docs/DECISIONS.md (D-033) says.
    const [, keyId, nonce, ciphertext, tag] = KNOWN_VALUE.split(".");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(ENCRYPTION_KEY_1, "base64"),
      Buffer.from(nonce ?? "", "base64url"),
      { authTagLength: 16 },
    );
    decipher.setAAD(
      encodeLengthPrefixed([
        "ai-market/field-encryption",
        "v1",
        keyId ?? "",
        LOCATION.table,
        LOCATION.column,
        LOCATION.rowId,
      ]),
    );
    decipher.setAuthTag(Buffer.from(tag ?? "", "base64url"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertext ?? "", "base64url")),
      decipher.final(),
    ]).toString("utf8");
    expect(plaintext).toBe(PLAINTEXT);
  });
});

describe("tampering makes decryption fail", () => {
  let stored: string;
  beforeEach(() => {
    stored = encryptField(PLAINTEXT, LOCATION);
  });

  it.each([
    ["the nonce", 2],
    ["the ciphertext", 3],
    ["the tag", 4],
  ])("a changed bit in %s", (_, index) => {
    expect(failureOf(flipBit(stored, index))).toBe("authentication-failed");
  });

  it("a changed last byte of the tag", () => {
    expect(failureOf(flipBit(stored, 4, 15))).toBe("authentication-failed");
  });

  it("a different key under the same id", () => {
    useFieldKeys({ encryption: [["k1", ENCRYPTION_KEY_2]] });
    expect(failureOf(stored)).toBe("authentication-failed");
  });

  it("the key id relabelled to another listed key", () => {
    useFieldKeys({
      encryption: [
        ["k1", ENCRYPTION_KEY_1],
        ["k2", ENCRYPTION_KEY_2],
      ],
    });
    expect(failureOf(withPart(stored, 1, "k2"))).toBe("authentication-failed");
  });

  it.each([
    ["the table", { ...LOCATION, table: "buyer_profiles" }],
    ["the column", { ...LOCATION, column: "legal_address" }],
    [
      "the row id",
      { ...LOCATION, rowId: "6f1c2b9e-0d4a-4c1e-9a77-3b5e2f8d1c41" },
    ],
  ])("another row's location: %s", (_, location) => {
    expect(failureOf(stored, location)).toBe("authentication-failed");
  });

  it("a table and column that join to the same text", () => {
    // ("ab", "c") and ("a", "bc") would collide if the parts were simply
    // concatenated.
    const joined = encryptField(PLAINTEXT, {
      table: "ab",
      column: "c",
      rowId: "1",
    });
    expect(failureOf(joined, { table: "a", column: "bc", rowId: "1" })).toBe(
      "authentication-failed",
    );
    expect(
      failureOf(joined, { table: "ab", column: "c", rowId: "1" }),
    ).toBeNull();
  });

  it("a value copied from another row", () => {
    const other = encryptField(PLAINTEXT, { ...LOCATION, rowId: "other" });
    expect(failureOf(other)).toBe("authentication-failed");
  });
});

describe("malformed stored values are rejected", () => {
  let stored: string;
  beforeEach(() => {
    stored = encryptField(PLAINTEXT, LOCATION);
  });

  const nonce = (bytes: number) => Buffer.alloc(bytes, 7).toString("base64url");

  it.each<[string, (value: string) => string]>([
    ["an empty string", () => ""],
    ["four parts", (value) => value.split(".").slice(0, 4).join(".")],
    ["six parts", (value) => `${value}.x`],
    ["another version", (value) => withPart(value, 0, "v2")],
    ["an upper-case version", (value) => withPart(value, 0, "V1")],
    ["an invalid key id", (value) => withPart(value, 1, "K1")],
    ["an empty key id", (value) => withPart(value, 1, "")],
    [
      "a padded nonce",
      (value) => withPart(value, 2, `${value.split(".")[2]}=`),
    ],
    [
      "standard base64 in a part",
      (value) => withPart(value, 2, "+/+/+/+/+/+/+/+/"),
    ],
    [
      "unused bits set in the tag",
      // 16 bytes end in a character whose low 4 bits are unused (A, Q, g or
      // w); the next character decodes to the same bytes, which Node accepts.
      (value) =>
        withPart(value, 4, withUnusedBitSet(value.split(".")[4] ?? "")),
    ],
    ["an 11-byte nonce", (value) => withPart(value, 2, nonce(11))],
    ["a 16-byte nonce", (value) => withPart(value, 2, nonce(16))],
    ["a 15-byte tag", (value) => withPart(value, 4, nonce(15))],
    ["a 17-byte tag", (value) => withPart(value, 4, nonce(17))],
    ["whitespace around it", (value) => ` ${value}`],
    ["a huge value", (value) => withPart(value, 3, "A".repeat(200_000))],
  ])("%s", (_, change) => {
    expect(failureOf(change(stored))).toBe("malformed");
  });

  it("tests unused bits with the same bytes in another spelling", () => {
    const tag = stored.split(".")[4] ?? "";
    const respelled = withUnusedBitSet(tag);
    expect(respelled).not.toBe(tag);
    expect(Buffer.from(respelled, "base64url")).toEqual(
      Buffer.from(tag, "base64url"),
    );
  });

  it("an unknown key id", () => {
    expect(failureOf(withPart(stored, 1, "k7"))).toBe("unknown-key");
  });

  it("a value that isn't a string", () => {
    // Database rows are data from outside; a null or number must not crash.
    for (const value of [null, undefined, 42, {}]) {
      expect(failureOf(value as unknown as string)).toBe("malformed");
    }
  });
});

describe("caller mistakes", () => {
  it.each<[string, FieldLocation]>([
    ["an upper-case table", { ...LOCATION, table: "Sellers" }],
    ["a table with a dot", { ...LOCATION, table: "public.sellers" }],
    ["an empty column", { ...LOCATION, column: "" }],
    ["a 64-character column", { ...LOCATION, column: "c".repeat(64) }],
    ["an empty row id", { ...LOCATION, rowId: "" }],
    ["a row id over 256 characters", { ...LOCATION, rowId: "1".repeat(257) }],
    ["a row id with a lone surrogate", { ...LOCATION, rowId: "a\uD800" }],
  ])("rejects %s", (_, location) => {
    expect(() => encryptField(PLAINTEXT, location)).toThrow(FieldInputError);
    expect(() =>
      decryptField(encryptField(PLAINTEXT, LOCATION), location),
    ).toThrow(FieldInputError);
  });

  it("rejects text that isn't well-formed Unicode", () => {
    expect(() => encryptField("a\uDC00b", LOCATION)).toThrow(FieldInputError);
  });

  it("rejects a value over the size limit", () => {
    expect(() =>
      encryptField("x".repeat(MAX_PLAINTEXT_BYTES + 1), LOCATION),
    ).toThrow(FieldInputError);
  });

  it("rejects a value that isn't text", () => {
    expect(() => encryptField(42 as unknown as string, LOCATION)).toThrow(
      FieldInputError,
    );
  });
});

describe("key rotation", () => {
  const ROTATED = {
    encryption: [
      ["k2", ENCRYPTION_KEY_2],
      ["k1", ENCRYPTION_KEY_1],
    ],
    activeKeyId: "k2",
  } as const;

  it("encrypts new values with the active key", () => {
    useFieldKeys(ROTATED);
    expect(encryptField(PLAINTEXT, LOCATION).startsWith("v1.k2.")).toBe(true);
  });

  it("still decrypts old values while their key is listed", () => {
    const old = encryptField(PLAINTEXT, LOCATION);
    useFieldKeys(ROTATED);
    expect(decryptField(old, LOCATION).reveal()).toBe(PLAINTEXT);
  });

  it("reports which values need rotation", () => {
    const old = encryptField(PLAINTEXT, LOCATION);
    expect(needsRotation(old)).toBe(false);
    useFieldKeys(ROTATED);
    expect(needsRotation(old)).toBe(true);
    expect(needsRotation(encryptField(PLAINTEXT, LOCATION))).toBe(false);
    // A key no longer listed needs rotation too (and can't get it).
    expect(needsRotation(withPart(old, 1, "k0"))).toBe(true);
  });

  it("re-encrypts an old value under the active key", () => {
    const old = encryptField(PLAINTEXT, LOCATION);
    useFieldKeys(ROTATED);
    const rotated = reencrypt(old, LOCATION);
    expect(rotated.startsWith("v1.k2.")).toBe(true);
    expect(rotated.split(".")[2]).not.toBe(old.split(".")[2]);
    expect(needsRotation(rotated)).toBe(false);
    expect(decryptField(rotated, LOCATION).reveal()).toBe(PLAINTEXT);

    // Once rotated, the old key can go.
    useFieldKeys({ encryption: [["k2", ENCRYPTION_KEY_2]], activeKeyId: "k2" });
    expect(decryptField(rotated, LOCATION).reveal()).toBe(PLAINTEXT);
    expect(failureOf(old)).toBe("unknown-key");
  });

  it("leaves a current value as it is", () => {
    const current = encryptField(PLAINTEXT, LOCATION);
    expect(reencrypt(current, LOCATION)).toBe(current);
  });

  it("refuses to pass a tampered current value as current", () => {
    const current = encryptField(PLAINTEXT, LOCATION);
    expect(() => reencrypt(flipBit(current, 3), LOCATION)).toThrow(
      DecryptionError,
    );
  });

  it("binds the re-encrypted value to the same location", () => {
    const old = encryptField(PLAINTEXT, LOCATION);
    useFieldKeys(ROTATED);
    const rotated = reencrypt(old, LOCATION);
    expect(failureOf(rotated, { ...LOCATION, rowId: "other" })).toBe(
      "authentication-failed",
    );
  });

  it("can't re-encrypt into another row", () => {
    const old = encryptField(PLAINTEXT, LOCATION);
    useFieldKeys(ROTATED);
    expect(() => reencrypt(old, { ...LOCATION, rowId: "other" })).toThrow(
      DecryptionError,
    );
  });

  it("rejects a malformed value", () => {
    expect(() => needsRotation("v1.k1")).toThrow(DecryptionError);
  });
});
