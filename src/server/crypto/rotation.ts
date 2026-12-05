import "server-only";

import { assertIdentifier } from "./encoding";
import {
  DecryptionError,
  FieldInputError,
  type DecryptionFailureReason,
} from "./errors";
import { reencrypt } from "./field";

// Key rotation for encrypted columns (P1-13, D-033). The queued re-encrypt
// job (Supabase Queues, once P0-08 and P1-01 give the app a database) reads
// a page of rows from one column, calls reencryptBatch, and writes back
// each update only where the column still holds `previous`, so a value a
// user changed meanwhile is never overwritten with an older one. The batch
// itself touches no database or queue: it is pure apart from the keys and
// the random nonces, and safe to run again on the same rows.

/** One encrypted cell as read from the database. */
export interface EncryptedCell {
  readonly rowId: string;
  readonly stored: string;
}

/** A cell to write back: the new value, and the value it replaces. */
export interface ReencryptedCell {
  readonly rowId: string;
  /** Write only if the column still holds this (compare-and-set). */
  readonly previous: string;
  readonly stored: string;
}

/** A cell that couldn't be moved; the reason is a code, never the value. */
export interface ReencryptFailure {
  readonly rowId: string;
  readonly reason: DecryptionFailureReason;
}

export interface ReencryptBatchResult {
  readonly updates: readonly ReencryptedCell[];
  readonly failures: readonly ReencryptFailure[];
  readonly counts: {
    readonly total: number;
    /** Moved to the active key; one entry each in `updates`. */
    readonly reencrypted: number;
    /** Already under the active key and left as they are. */
    readonly alreadyCurrent: number;
    /** Couldn't be decrypted; one entry each in `failures`. */
    readonly failed: number;
  };
}

/** The table and column a batch belongs to. */
export interface EncryptedColumn {
  readonly table: string;
  readonly column: string;
}

/**
 * Re-encrypts every cell of one column that isn't under the active key.
 * Cells already current are checked, counted and left out of `updates`, so
 * a second run over the same rows returns no updates. A cell that fails to
 * decrypt is reported in `failures` and doesn't stop the batch; the job
 * alerts on failures. An old key comes out of FIELD_ENCRYPTION_KEYS only
 * after a full run over every encrypted column finds nothing left under it.
 */
export function reencryptBatch(
  { table, column }: EncryptedColumn,
  cells: readonly EncryptedCell[],
): ReencryptBatchResult {
  assertIdentifier(table, "table");
  assertIdentifier(column, "column");
  const seen = new Set<string>();
  for (const { rowId } of cells) {
    if (seen.has(rowId)) {
      // Two writes to one row from one batch can't both be right.
      throw new FieldInputError("A batch lists the same row twice.");
    }
    seen.add(rowId);
  }

  const updates: ReencryptedCell[] = [];
  const failures: ReencryptFailure[] = [];
  let alreadyCurrent = 0;
  for (const { rowId, stored } of cells) {
    try {
      // reencrypt authenticates current values too and returns them as
      // they are, so a damaged value under the active key is a failure
      // here rather than counted as done.
      const next = reencrypt(stored, { table, column, rowId });
      if (next === stored) {
        alreadyCurrent += 1;
      } else {
        updates.push({ rowId, previous: stored, stored: next });
      }
    } catch (error) {
      if (!(error instanceof DecryptionError)) {
        // Bad keys or a bad row id are the caller's to fix; stop the batch.
        throw error;
      }
      failures.push({ rowId, reason: error.reason });
    }
  }
  return {
    updates,
    failures,
    counts: {
      total: cells.length,
      reencrypted: updates.length,
      alreadyCurrent,
      failed: failures.length,
    },
  };
}
