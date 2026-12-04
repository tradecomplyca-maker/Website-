import { cx } from "@/lib/class-names";

// Classes for Button and IconButton (./button.tsx, ./icon-button.tsx). Kept
// out of those "use client" files so Server Components, such as the /dev/ui
// gallery, can read the variant and size lists too.

export const BUTTON_VARIANTS = [
  "primary",
  "secondary",
  "ghost",
  "destructive",
] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];

export const BUTTON_SIZES = ["sm", "md", "lg"] as const;
export type ButtonSize = (typeof BUTTON_SIZES)[number];

/**
 * Colors per variant, shared with IconButton. Every text color sits on a
 * background it is contrast-checked against (src/lib/design-tokens.ts):
 * `accent-fg` on `accent`, `fg` on `canvas` and `surface`, and `canvas` on
 * `danger-fg` (the same pair as `danger-fg` on `canvas`). Hover styles use
 * React Aria's `data-hovered`, which is set for a mouse only, never for
 * touch, and not while the button is disabled or pending.
 */
export const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-accent text-accent-fg data-hovered:bg-accent/90",
  secondary: "border-border-strong bg-canvas text-fg data-hovered:bg-surface",
  ghost: "border-transparent bg-transparent text-fg data-hovered:bg-surface",
  destructive:
    "border-transparent bg-danger-fg text-canvas data-hovered:bg-danger-fg/90",
};

/**
 * Heights 32, 40 and 48 px. On touch screens (a coarse pointer) every
 * button is at least 44 by 44 px, the size docs/UI.md asks for primary
 * actions; elsewhere the smallest is 32 px, above the 24 px minimum.
 * Heights are minimums, so a long label wraps instead of spilling out.
 */
export const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 py-1 text-sm pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  md: "min-h-10 px-4 py-2 text-sm pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  lg: "min-h-12 px-6 py-2 text-base pointer-coarse:min-w-11",
};

/** Shared by Button and IconButton: layout, focus and the disabled and pending looks. */
export const BUTTON_BASE_CLASSES =
  "inline-flex max-w-full items-center justify-center gap-2 rounded border font-medium transition-colors data-disabled:cursor-not-allowed data-disabled:opacity-50 data-pending:cursor-wait";

export function buttonClassName({
  variant,
  size,
}: {
  readonly variant: ButtonVariant;
  readonly size: ButtonSize;
}): string {
  return cx(
    BUTTON_BASE_CLASSES,
    BUTTON_VARIANT_CLASSES[variant],
    BUTTON_SIZE_CLASSES[size],
  );
}
