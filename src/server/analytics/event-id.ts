import "server-only";

import { randomBytes } from "node:crypto";

// Event ids (P10-07, D-034). PostHog's capture API asks for a UUIDv7 per
// event: it starts with the creation time in milliseconds, so ids sort by
// time, and the other 74 bits are random. Node has no built-in v7 yet, and
// the layout is a few lines (RFC 9562, section 5.7).

/** A new UUIDv7, lowercase with hyphens, for `event_id`. */
export function newEventId(now: number = Date.now()): string {
  const bytes = randomBytes(16);
  // 48-bit big-endian Unix time in milliseconds.
  bytes.writeUIntBE(now, 0, 6);
  // Version 7 in the high nibble of byte 6.
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  // The RFC variant (binary 10) in the top bits of byte 8.
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
