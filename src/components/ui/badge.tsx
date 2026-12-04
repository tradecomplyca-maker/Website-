import type { ReactNode } from "react";

import { cx } from "@/lib/class-names";

// A short status label (docs/UI.md). The text says what it means; the color
// only supports it. Risk levels use the RiskBadge feature component with
// the fixed risk colors, never a Badge tone.

export const BADGE_TONES = [
  "neutral",
  "info",
  "success",
  "warning",
  "danger",
] as const;
export type BadgeTone = (typeof BADGE_TONES)[number];

/**
 * Each tone's text sits on a background it is contrast-checked against
 * (src/lib/design-tokens.ts): `fg-muted` on `surface`, and each status
 * `-fg` on its own `-bg` tint.
 */
export const BADGE_TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface text-fg-muted",
  info: "border-transparent bg-info-bg text-info-fg",
  success: "border-transparent bg-success-bg text-success-fg",
  warning: "border-transparent bg-warning-bg text-warning-fg",
  danger: "border-transparent bg-danger-bg text-danger-fg",
};

export interface BadgeProps {
  /** The label, such as "Verified". */
  readonly children: ReactNode;
  /** Default `neutral`. */
  readonly tone?: BadgeTone;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function Badge({ children, tone = "neutral", className }: BadgeProps) {
  return (
    <span
      className={cx(
        // A long label wraps inside the badge rather than spilling out.
        "inline-flex max-w-full items-center rounded border px-2 py-1 text-xs font-medium wrap-anywhere",
        BADGE_TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
