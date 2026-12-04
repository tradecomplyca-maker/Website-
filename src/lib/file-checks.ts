// Checks on files a person picks or drops before they are uploaded
// (P0-12b, D-028): the type, the size and the number of files, so a wrong
// file is turned away at once with a clear message. These are a courtesy,
// not a security control: the browser reports a file's type from its name,
// and anyone can skip this code. The upload URL limits the size, and the
// scan workers check every file's real content in quarantine before anyone
// can download it (CLAUDE.md, security rules). Pure functions.

/** What a file picker or drop zone accepts: MIME types (`application/zip`), wildcards (`image/*`) or extensions (`.tar.gz`). */
export type AcceptList = readonly string[];

/** The parts of a `File` these checks read. */
export interface FileFacts {
  readonly name: string;
  readonly size: number;
  /** The MIME type the browser guessed from the name; empty when it doesn't know. */
  readonly type: string;
}

export type FileRejectionReason = "type" | "size" | "count";

export interface FileRejection<F extends FileFacts = FileFacts> {
  readonly file: F;
  readonly reason: FileRejectionReason;
}

export interface FileLimits {
  /** Empty or left out: any type. */
  readonly accept?: AcceptList;
  /** The largest file allowed, in bytes. */
  readonly maxFileSize: number;
  /** The most files allowed in total, counting those already added. */
  readonly maxFiles?: number;
  /** Files already added, which count against `maxFiles`. Default 0. */
  readonly existingCount?: number;
}

function isExtension(entry: string): boolean {
  return entry.startsWith(".");
}

/**
 * Whether a file matches one entry of an accept list. Extensions match the
 * end of the name, ignoring case, so `.tar.gz` matches `site.TAR.GZ`. MIME
 * types match the browser's guess exactly, ignoring case; `image/*`
 * matches every `image/` type.
 */
function matchesEntry(file: FileFacts, rawEntry: string): boolean {
  const entry = rawEntry.trim().toLowerCase();
  if (entry === "") return false;
  if (isExtension(entry)) {
    const name = file.name.toLowerCase();
    return name.length > entry.length && name.endsWith(entry);
  }
  const type = file.type.trim().toLowerCase();
  if (type === "") return false;
  if (entry.endsWith("/*")) return type.startsWith(entry.slice(0, -1));
  return type === entry;
}

/** Whether a file matches an accept list; an empty list accepts any file. */
export function matchesAccept(
  file: FileFacts,
  accept: AcceptList = [],
): boolean {
  if (accept.length === 0) return true;
  return accept.some((entry) => matchesEntry(file, entry));
}

/**
 * Splits picked or dropped files into those to add and those to turn away,
 * with the reason for each: the wrong type first, then too big, then one
 * more than `maxFiles` allows. Files keep their order; accepted files fill
 * the free places in that order.
 */
export function checkFiles<F extends FileFacts>(
  files: readonly F[],
  limits: FileLimits,
): { accepted: F[]; rejected: FileRejection<F>[] } {
  if (!Number.isSafeInteger(limits.maxFileSize) || limits.maxFileSize < 1) {
    throw new Error("maxFileSize must be a whole number of bytes above 0.");
  }
  const free =
    limits.maxFiles === undefined
      ? Number.POSITIVE_INFINITY
      : Math.max(0, limits.maxFiles - (limits.existingCount ?? 0));

  const accepted: F[] = [];
  const rejected: FileRejection<F>[] = [];
  for (const file of files) {
    if (!matchesAccept(file, limits.accept)) {
      rejected.push({ file, reason: "type" });
    } else if (file.size > limits.maxFileSize) {
      rejected.push({ file, reason: "size" });
    } else if (accepted.length >= free) {
      rejected.push({ file, reason: "count" });
    } else {
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}

const SIZE_UNITS = [
  { unit: "byte", bytes: 1 },
  { unit: "kilobyte", bytes: 1_000 },
  { unit: "megabyte", bytes: 1_000_000 },
  { unit: "gigabyte", bytes: 1_000_000_000 },
  { unit: "terabyte", bytes: 1_000_000_000_000 },
] as const;

/**
 * A file size for people, in decimal units as macOS, iOS and most download
 * pages show them (1 MB is 1,000,000 bytes), with at most one decimal and
 * the unit's name translated by Intl: "500 MB", "1.5 GB", "12 kB".
 */
export function formatFileSize(bytes: number, locale?: string): string {
  if (!Number.isSafeInteger(bytes) || bytes < 0) {
    throw new Error(`${bytes} is not a whole number of bytes.`);
  }
  // The largest unit that keeps the number at 1 or more, moving up a unit
  // when rounding would show 1,000 of the smaller one.
  let index = 0;
  for (let next = 1; next < SIZE_UNITS.length; next++) {
    const unit = SIZE_UNITS[next];
    if (unit !== undefined && bytes >= unit.bytes * 0.99995) index = next;
  }
  const { unit, bytes: perUnit } = SIZE_UNITS[index] ?? SIZE_UNITS[0];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    unitDisplay: "short",
    maximumFractionDigits: unit === "byte" ? 0 : 1,
  }).format(bytes / perUnit);
}
