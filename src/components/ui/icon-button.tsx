"use client";

import type { ReactNode } from "react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from "react-aria-components/Button";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import {
  BUTTON_BASE_CLASSES,
  BUTTON_VARIANT_CLASSES,
  type ButtonSize,
  type ButtonVariant,
} from "./button-styles";

// A square button that shows only an icon, such as Close (docs/UI.md). With
// no visible text, its `aria-label` is the only name screen readers get, so
// the type requires one and an empty one throws.

/**
 * 32, 40 or 48 px square; at least 44 by 44 px on touch screens (a coarse
 * pointer), as for Button.
 */
export const ICON_BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "size-8 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  md: "size-10 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  lg: "size-12",
};

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "[&_svg]:size-4",
  md: "[&_svg]:size-5",
  lg: "[&_svg]:size-6",
};

export type IconButtonProps = Omit<
  AriaButtonProps,
  | "children"
  | "className"
  | "style"
  | "isPending"
  | "render"
  | "aria-label"
  | "aria-labelledby"
> & {
  /** What the button does, such as "Close"; the only text screen readers get. */
  readonly "aria-label": string;
  /** A decorative icon, such as one from ./icons; sized by the button. */
  readonly icon: ReactNode;
  /** Default `ghost`. */
  readonly variant?: ButtonVariant;
  /** Default `md`. */
  readonly size?: ButtonSize;
  /** Layout only, such as a margin; never colors or sizes. */
  readonly className?: string;
};

export function IconButton({
  "aria-label": label,
  icon,
  variant = "ghost",
  size = "md",
  className,
  ...props
}: IconButtonProps) {
  return (
    <AriaButton
      {...props}
      aria-label={requireText(label, "The IconButton aria-label")}
      className={cx(
        BUTTON_BASE_CLASSES,
        BUTTON_VARIANT_CLASSES[variant],
        ICON_BUTTON_SIZE_CLASSES[size],
        ICON_SIZE_CLASSES[size],
        "shrink-0",
        className,
      )}
    >
      {icon}
    </AriaButton>
  );
}
