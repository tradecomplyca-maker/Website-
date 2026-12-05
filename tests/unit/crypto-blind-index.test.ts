import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  blindIndex,
  blindIndexCandidates,
  blindIndexNeedsRotation,
  FieldInputError,
  normalizeForBlindIndex,
  SensitiveValue,
  type BlindIndexTarget,
} from "@/server/crypto";
import { encodeLengthPrefixed } from "@/server/crypto/encoding";

import {
  BLIND_INDEX_KEY_1,
  BLIND_INDEX_KEY_2,
  clearFieldKeys,
  ENCRYPTION_KEY_2,
  useFieldKeys,
} from "./support/field-keys";

const VAT: BlindIndexTarget = {
  table: "seller_tax_details",
  column: "vat_number",
  normalization: "compact",
};

// Computed by this module with BLIND_INDEX_KEY_1 as b1 when the format was
// set (P1-13). If it changes, every stored index stops matching.
const KNOWN_INDEX = "v1.b1.3X08dE2xwfJBjXXF6sU358Kccmee7OeTeW1sRmMYnYQ";

beforeEach(() => useFieldKeys());
afterEach(clearFieldKeys);

describe("normalizeForBlindIndex", () => {
  it.each([
    ["exact", "  Abc  Def\t", "Abc  Def"],
    ["exact", "ｆｕｌｌ", "full"],
    ["caseless", "  Jane   Q.\tSELLER ", "jane q. seller"],
    ["caseless", "İstanbul", "i̇stanbul".normalize("NFKC")],
    ["caseless", "ＪＡＮＥ", "jane"],
    ["compact", "de 123-456.789", "DE123456789"],
    ["compact", "+1 (555) 010-0199", "+15550100199"],
    ["compact", "ＤＥ１２３", "DE123"],
    ["compact", "12/345 67", "1234567"],
  ] as const)("%s: %j becomes %j", (normalization, input, expected) => {
    expect(normalizeForBlindIndex(input, normalization)).toBe(expected);
  });
});

describe("blindIndex", () => {
  it("is deterministic", () => {
    expect(blindIndex("DE 123 456 789", VAT)).toBe(
      blindIndex("DE 123 456 789", VAT),
    );
  });

  it("still gives the index computed when the format was set", () => {
    expect(blindIndex("DE 123 456 789", VAT)).toBe(KNOWN_INDEX);
  });

  it("is an HMAC-SHA-256 over the documented input", () => {
    // An independent computation, so the construction stays what
    // docs/DECISIONS.md (D-033) says.
    const mac = createHmac("sha256", Buffer.from(BLIND_INDEX_KEY_1, "base64"))
      .update(
        encodeLengthPrefixed([
          "ai-market/blind-index",
          "v1",
          VAT.table,
          VAT.column,
          VAT.normalization,
          "DE123456789",
        ]),
      )
      .digest("base64url");
    expect(blindIndex("DE 123 456 789", VAT)).toBe(`v1.b1.${mac}`);
  });

  it("matches the same value however it is typed", () => {
    expect(blindIndex("de123456789", VAT)).toBe(KNOWN_INDEX);
    expect(blindIndex(" DE-123.456.789 ", VAT)).toBe(KNOWN_INDEX);
    expect(blindIndex(new SensitiveValue("DE 123 456 789"), VAT)).toBe(
      KNOWN_INDEX,
    );
  });

  it("differs for different values", () => {
    expect(blindIndex("DE 123 456 780", VAT)).not.toBe(KNOWN_INDEX);
  });

  it("separates columns, tables and normalizations", () => {
    const indexes = [
      blindIndex("DE123456789", VAT),
      blindIndex("DE123456789", { ...VAT, column: "tax_id" }),
      blindIndex("DE123456789", { ...VAT, table: "buyer_tax_details" }),
      blindIndex("DE123456789", { ...VAT, normalization: "exact" }),
    ];
    expect(new Set(indexes).size).toBe(indexes.length);
  });

  it("doesn't depend on the encryption keys", () => {
    useFieldKeys({ encryption: [["k9", ENCRYPTION_KEY_2]], activeKeyId: "k9" });
    expect(blindIndex("DE 123 456 789", VAT)).toBe(KNOWN_INDEX);
  });

  it("changes with the blind index key and names it", () => {
    useFieldKeys({
      blindIndex: [["b2", BLIND_INDEX_KEY_2]],
      activeBlindIndexKeyId: "b2",
    });
    const index = blindIndex("DE 123 456 789", VAT);
    expect(index.startsWith("v1.b2.")).toBe(true);
    expect(index.slice(6)).not.toBe(KNOWN_INDEX.slice(6));
  });

  it("never contains the value", () => {
    expect(KNOWN_INDEX).not.toMatch(/123|456|789|DE/);
  });

  it.each([
    ["an empty value", ""],
    ["only whitespace", " \t\n"],
    ["only separators", " - . / "],
  ])("rejects %s", (_, value) => {
    expect(() => blindIndex(value, VAT)).toThrow(FieldInputError);
  });

  it("rejects a bad target or text", () => {
    expect(() => blindIndex("x", { ...VAT, column: "VAT" })).toThrow(
      FieldInputError,
    );
    expect(() =>
      blindIndex("x", {
        ...VAT,
        normalization: "fuzzy" as BlindIndexTarget["normalization"],
      }),
    ).toThrow(FieldInputError);
    expect(() => blindIndex("a\uD800", VAT)).toThrow(FieldInputError);
  });
});

describe("blind index key rotation", () => {
  const ROTATING = {
    blindIndex: [
      ["b1", BLIND_INDEX_KEY_1],
      ["b2", BLIND_INDEX_KEY_2],
    ],
    activeBlindIndexKeyId: "b2",
  } as const;

  it("lists the index under every key, the active key's first", () => {
    useFieldKeys(ROTATING);
    const candidates = blindIndexCandidates("DE 123 456 789", VAT);
    expect(candidates).toHaveLength(2);
    expect(candidates[0]).toBe(blindIndex("DE 123 456 789", VAT));
    expect(candidates[0]?.startsWith("v1.b2.")).toBe(true);
    expect(candidates[1]).toBe(KNOWN_INDEX);
  });

  it("lists one index outside a rotation", () => {
    expect(blindIndexCandidates("DE 123 456 789", VAT)).toEqual([KNOWN_INDEX]);
  });

  it("reports which stored indexes need recomputing", () => {
    expect(blindIndexNeedsRotation(KNOWN_INDEX)).toBe(false);
    useFieldKeys(ROTATING);
    expect(blindIndexNeedsRotation(KNOWN_INDEX)).toBe(true);
    expect(blindIndexNeedsRotation(blindIndex("x", VAT))).toBe(false);
  });

  it.each([
    "",
    "v1.b1",
    "v2.b1.3X08dE2xwfJBjXXF6sU358Kccmee7OeTeW1sRmMYnYQ",
    "v1.B1.3X08dE2xwfJBjXXF6sU358Kccmee7OeTeW1sRmMYnYQ",
    "v1.b1.3X08dE2xwfJBjXXF6sU358Kccmee7OeTeW1sRmMYnY",
    "v1.b1.3X08dE2xwfJBjXXF6sU358Kccmee7OeTeW1sRmMYnYQ=",
    "v1.b1.3X08dE2xwfJBjXXF6sU358Kccmee7OeTeW1sRmMYnYQ.x",
  ])("rejects %j as a stored index", (stored) => {
    expect(() => blindIndexNeedsRotation(stored)).toThrow(FieldInputError);
  });
});
