"use client";

import type { ReactNode } from "react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from "react-aria-components/Button";
import { ProgressBar as AriaProgressBar } from "react-aria-components/ProgressBar";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import {
  buttonClassName,
  type ButtonSize,
  type ButtonVariant,
} from "./button-styles";
import { Spinner } from "./spinner";

export type { ButtonSize, ButtonVariant } from "./button-styles";

// Buttons (docs/UI.md). React Aria's Button handles presses the same way for
// mouse, touch, pen, keyboard and screen readers, and its pending state
// keeps the button focusable while ignoring every press, so a loading
// button can't submit twice (a submit button also stops submitting its form
// on Enter in a field while it is pending).

type LoadingProps =
  | { readonly loading?: false; readonly loadingLabel?: never }
  | {
      /** While true the button shows a spinner and ignores presses, but keeps its focus. */
      readonly loading: boolean;
      /** Announced while loading, such as "Saving"; required with `loading`. */
      readonly loadingLabel: string;
    };

export type ButtonProps = Omit<
  AriaButtonProps,
  "children" | "className" | "style" | "isPending" | "render"
> &
  LoadingProps & {
    /** The visible label. */
    readonly children: ReactNode;
    /** Default `primary`. Use one primary button per view. */
    readonly variant?: ButtonVariant;
    /** Default `md`. */
    readonly size?: ButtonSize;
    /** A decorative icon, such as one from ./icons. */
    readonly icon?: ReactNode;
    /** Where the icon sits: before the label (`start`, the default) or after it. Follows the reading direction. */
    readonly iconPosition?: "start" | "end";
    /** Layout only, such as a margin or `w-full`; never colors or sizes. */
    readonly className?: string;
  };

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon,
  iconPosition = "start",
  loading = false,
  loadingLabel,
  className,
  ...props
}: ButtonProps) {
  // The spinner takes the icon's place, or the start if there is no icon.
  // React Aria names it as the button's progress bar and announces the
  // change when the button has focus.
  const spinner = loading ? (
    <AriaProgressBar
      isIndeterminate
      aria-label={requireText(loadingLabel ?? "", "The Button loadingLabel")}
      className="inline-flex"
    >
      <Spinner decorative size="sm" />
    </AriaProgressBar>
  ) : null;
  const start = iconPosition === "start" ? (spinner ?? icon) : spinner;
  const end = iconPosition === "end" && !spinner ? icon : null;

  return (
    <AriaButton
      {...props}
      isPending={loading}
      className={cx(buttonClassName({ variant, size }), className)}
    >
      {start}
      <span className="min-w-0 wrap-anywhere">{children}</span>
      {end}
    </AriaButton>
  );
}
