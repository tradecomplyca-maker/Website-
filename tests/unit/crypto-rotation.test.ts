import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  decryptField,
  encryptField,
  FieldInputError,
  FieldKeyConfigError,
  needsRotation,
  reencryptBatch,
  type EncryptedCell,
} from "@/server/crypto";

import {
  clearFieldKeys,
  ENCRYPTION_KEY_1,
  ENCRYPTION_KEY_2,
  useFieldKeys,
} from "./support/field-keys";

const COLUMN = { table: "seller_tax_details", column: "tax_id" } as const;

const ROTATED = {
  encryption: [
    ["k2", ENCRYPTION_KEY_2],
    ["k1", ENCRYPTION_KEY_1],
  ],
  activeKeyId: "k2",
} as const;

function cell(rowId: string, value: string): EncryptedCell {
  return { rowId, stored: encryptField(value, { ...COLUMN, rowId }) };
}

/** A stored value with one bit of its ciphertext flipped. */
function tampered(stored: string): string {
  const parts = stored.split(".");
  const bytes = Buffer.from(parts[3] ?? "", "base64url");
  bytes[0] = (bytes[0] ?? 0) ^ 0x01;
  parts[3] = bytes.toString("base64url");
  return parts.join(".");
}

beforeEach(() => useFieldKeys());
afterEach(clearFieldKeys);

describe("reencryptBatch", () => {
  it("moves old values to the active key and counts every row", () => {
    const oldCells = [cell("r1", "12-3456789"), cell("r2", "98-7654321")];
    useFieldKeys(ROTATED);
    const current = cell("r3", "11-1111111");
    const broken = { rowId: "r4", stored: tampered(cell("r4", "x").stored) };
    const unknown = {
      rowId: "r5",
      stored: cell("r5", "x").stored.replace("v1.k2.", "v1.k0."),
    };
    const malformed = { rowId: "r6", stored: "not encrypted" };

    const result = reencryptBatch(COLUMN, [
      ...oldCells,
      current,
      broken,
      unknown,
      malformed,
    ]);

    expect(result.counts).toEqual({
      total: 6,
      reencrypted: 2,
      alreadyCurrent: 1,
      failed: 3,
    });
    expect(result.failures).toEqual([
      { rowId: "r4", reason: "authentication-failed" },
      { rowId: "r5", reason: "unknown-key" },
      { rowId: "r6", reason: "malformed" },
    ]);
    expect(result.updates.map(({ rowId }) => rowId)).toEqual(["r1", "r2"]);
    for (const [index, update] of result.updates.entries()) {
      expect(update.previous).toBe(oldCells[index]?.stored);
      expect(needsRotation(update.stored)).toBe(false);
      expect(
        decryptField(update.stored, {
          ...COLUMN,
          rowId: update.rowId,
        }).reveal(),
      ).toBe(["12-3456789", "98-7654321"][index]);
    }
  });

  it("is idempotent: a second run over the written rows changes nothing", () => {
    const cells = [cell("r1", "a"), cell("r2", "b")];
    useFieldKeys(ROTATED);
    const first = reencryptBatch(COLUMN, cells);
    const written = first.updates.map(({ rowId, stored }) => ({
      rowId,
      stored,
    }));

    const second = reencryptBatch(COLUMN, written);
    expect(second.updates).toEqual([]);
    expect(second.counts).toEqual({
      total: 2,
      reencrypted: 0,
      alreadyCurrent: 2,
      failed: 0,
    });
  });

  it("does nothing when every value is current", () => {
    const result = reencryptBatch(COLUMN, [cell("r1", "a")]);
    expect(result.updates).toEqual([]);
    expect(result.counts.alreadyCurrent).toBe(1);
  });

  it("handles an empty batch", () => {
    expect(reencryptBatch(COLUMN, []).counts).toEqual({
      total: 0,
      reencrypted: 0,
      alreadyCurrent: 0,
      failed: 0,
    });
  });

  it("fails a value that belongs to another column", () => {
    const fromElsewhere = {
      rowId: "r1",
      stored: encryptField("a", {
        ...COLUMN,
        column: "vat_number",
        rowId: "r1",
      }),
    };
    useFieldKeys(ROTATED);
    expect(reencryptBatch(COLUMN, [fromElsewhere]).failures).toEqual([
      { rowId: "r1", reason: "authentication-failed" },
    ]);
  });

  it("puts no value in its failures", () => {
    const stored = cell("r1", "secret-tax-id").stored;
    useFieldKeys(ROTATED);
    const { failures } = reencryptBatch(COLUMN, [
      { rowId: "r1", stored: tampered(stored) },
    ]);
    const printed = JSON.stringify(failures);
    expect(printed).not.toContain("secret-tax-id");
    expect(printed).not.toContain(stored.split(".")[3]);
  });

  it("rejects a batch that lists a row twice", () => {
    const one = cell("r1", "a");
    expect(() => reencryptBatch(COLUMN, [one, one])).toThrow(FieldInputError);
  });

  it("rejects a column that isn't an identifier", () => {
    expect(() =>
      reencryptBatch({ table: "seller tax", column: "tax_id" }, []),
    ).toThrow(FieldInputError);
  });

  it("stops on a key configuration error instead of counting failures", () => {
    const cells = [cell("r1", "a")];
    useFieldKeys({ activeKeyId: "k9" });
    expect(() => reencryptBatch(COLUMN, cells)).toThrow(FieldKeyConfigError);
  });
});
