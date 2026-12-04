"use client";

import {
  CheckboxButton,
  CheckboxField,
  type CheckboxFieldProps,
} from "react-aria-components/Checkbox";

import { cx } from "@/lib/class-names";
import { assertValidationMessages } from "@/lib/form-validation";
import { requireText } from "@/lib/required-text";

import { FOCUS_RING_CLASSES } from "./field-styles";
import { FieldMessages, type FieldMessagesProps } from "./form-field";
import { CheckIcon } from "./icons";

// A single yes-or-no choice with its label beside the box, such as "I
// accept the license terms" (docs/UI.md; D-028). The real control is a
// native checkbox, hidden but focusable, inside the label: Space toggles
// it, the whole label is the touch target, and a required box that is left
// unchecked stops the form and takes focus. The visible box draws the focus
// ring, and the check mark, not only the fill, shows it is checked.

/**
 * The box per state. Unchecked: the canvas inside a control edge (3:1).
 * Checked: the accent with a check mark in `accent-fg`. Checked but
 * read-only: `fg-muted` instead of the accent, so it looks settled.
 * Invalid: a `danger-fg` edge, beside the error text.
 */
export const CHECKBOX_BOX_CLASSES =
  "flex size-6 shrink-0 items-center justify-center rounded border border-border-strong bg-canvas text-accent-fg transition-colors group-data-hovered:border-fg-muted group-data-invalid:border-danger-fg group-data-selected:border-accent group-data-selected:bg-accent group-data-readonly:group-data-selected:border-fg-muted group-data-readonly:group-data-selected:bg-fg-muted group-data-readonly:group-data-selected:text-canvas";

export type CheckboxProps = Omit<
  CheckboxFieldProps,
  | "children"
  | "className"
  | "style"
  | "render"
  | "isInvalid"
  | "isIndeterminate"
  | "validationBehavior"
> &
  FieldMessagesProps & {
    /** The visible label, beside the box. */
    readonly label: string;
    /** Layout only, such as a margin. */
    readonly className?: string;
  };

export function Checkbox({
  label,
  description,
  errorMessage,
  validationMessages,
  className,
  ...props
}: CheckboxProps) {
  assertValidationMessages(
    { isRequired: props.isRequired },
    validationMessages,
    "Checkbox",
  );
  return (
    <CheckboxField
      {...props}
      validationBehavior="native"
      isInvalid={errorMessage ? true : undefined}
      className={cx("grid min-w-0 gap-1", className)}
    >
      <CheckboxButton
        className={cx(
          "group flex min-h-6 w-fit max-w-full items-start gap-3 rounded text-base text-fg data-disabled:cursor-not-allowed data-disabled:opacity-50",
          FOCUS_RING_CLASSES,
        )}
      >
        {/* One line of text tall, so the box sits on the first line. */}
        <span className="flex h-6 shrink-0 items-center">
          <span className={CHECKBOX_BOX_CLASSES}>
            <CheckIcon className="hidden size-4 group-data-selected:block" />
          </span>
        </span>
        <span className="min-w-0 wrap-anywhere">
          {requireText(label, "The Checkbox label")}
        </span>
      </CheckboxButton>
      {/* Help text and the error line up with the label, past the box. */}
      <div className="grid min-w-0 gap-1 ps-9">
        <FieldMessages
          description={description}
          errorMessage={errorMessage}
          validationMessages={validationMessages}
        />
      </div>
    </CheckboxField>
  );
}
