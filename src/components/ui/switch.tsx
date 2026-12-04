"use client";

import {
  SwitchButton,
  SwitchField,
  type SwitchFieldProps,
} from "react-aria-components/Switch";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { FOCUS_RING_CLASSES } from "./field-styles";
import { FieldMessages, type FieldMessagesProps } from "./form-field";

// An on-or-off setting that applies at once, such as "Email me when a scan
// finds a problem" (docs/UI.md; D-028); for a choice that is only sent with
// a form, use Checkbox. Screen readers hear a switch that is on or off;
// Space toggles it. The knob's position shows the state, not only the
// color: it sits at the start when off and at the end when on, following
// the reading direction.

/**
 * The track and the knob. Off: the canvas inside a control edge, with a
 * `fg-muted` knob. On: the accent with an `accent-fg` knob. On but
 * read-only: `fg-muted` with a canvas knob. Every pair is contrast-checked.
 * The edge is a 1 px outline drawn inside the track rather than a border,
 * so the knob travels a whole 20 px, and it stays in Windows' forced
 * colors, which drop box shadows.
 */
export const SWITCH_TRACK_CLASSES =
  "flex h-6 w-11 shrink-0 items-center rounded bg-canvas p-1 outline-1 outline-solid -outline-offset-1 outline-border-strong transition-colors group-data-hovered:outline-fg-muted group-data-invalid:outline-danger-fg group-data-selected:bg-accent group-data-selected:outline-accent group-data-readonly:group-data-selected:bg-fg-muted group-data-readonly:group-data-selected:outline-fg-muted";

export const SWITCH_KNOB_CLASSES =
  "size-4 rounded bg-fg-muted transition-transform group-data-selected:translate-x-5 group-data-selected:bg-accent-fg rtl:group-data-selected:-translate-x-5 group-data-readonly:group-data-selected:bg-canvas";

export type SwitchProps = Omit<
  SwitchFieldProps,
  "children" | "className" | "style" | "render" | "isInvalid"
> &
  Omit<FieldMessagesProps, "validationMessages"> & {
    /** The visible label, beside the switch: the setting it turns on, such as "Email me about new versions". */
    readonly label: string;
    /** Layout only, such as a margin. */
    readonly className?: string;
  };

export function Switch({
  label,
  description,
  errorMessage,
  className,
  ...props
}: SwitchProps) {
  return (
    <SwitchField
      {...props}
      isInvalid={errorMessage ? true : undefined}
      className={cx("grid min-w-0 gap-1", className)}
    >
      <SwitchButton
        className={cx(
          "group flex min-h-6 w-fit max-w-full items-start gap-3 rounded text-base text-fg data-disabled:cursor-not-allowed data-disabled:opacity-50",
          FOCUS_RING_CLASSES,
        )}
      >
        <span className={SWITCH_TRACK_CLASSES}>
          <span className={SWITCH_KNOB_CLASSES} />
        </span>
        <span className="min-w-0 wrap-anywhere">
          {requireText(label, "The Switch label")}
        </span>
      </SwitchButton>
      {/* Help text and the error line up with the label, past the track. */}
      <div className="grid min-w-0 gap-1 ps-14">
        <FieldMessages description={description} errorMessage={errorMessage} />
      </div>
    </SwitchField>
  );
}
