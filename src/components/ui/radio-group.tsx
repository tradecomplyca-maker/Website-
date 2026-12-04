"use client";

import {
  RadioButton,
  RadioField,
  RadioGroup as AriaRadioGroup,
  Text,
  type RadioGroupProps as AriaRadioGroupProps,
} from "react-aria-components/RadioGroup";

import { cx } from "@/lib/class-names";
import { assertValidationMessages } from "@/lib/form-validation";
import { requireText } from "@/lib/required-text";

import { FIELD_HINT_CLASSES, FOCUS_RING_CLASSES } from "./field-styles";
import { FormField, type FieldMessagesProps } from "./form-field";

// One choice from a few options that are all shown, such as a pricing model
// (docs/UI.md; D-028). The group is one stop in the tab order: Tab enters
// it at the chosen option (or the first), the arrow keys move the choice,
// and Tab leaves it. Each option can have help text of its own; the group
// has a label, help text and an error, tied to it with `aria-describedby`.

/**
 * The circle per state. The chosen option shows a dot inside, not only a
 * color: the accent, or `fg-muted` when the group is read-only.
 */
export const RADIO_CIRCLE_CLASSES =
  "flex size-6 shrink-0 items-center justify-center rounded-full border border-border-strong bg-canvas transition-colors group-data-hovered:border-fg-muted group-data-invalid:border-danger-fg group-data-selected:border-accent group-data-readonly:group-data-selected:border-fg-muted";

export const RADIO_DOT_CLASSES =
  "hidden size-3 rounded-full bg-accent group-data-selected:block group-data-readonly:bg-fg-muted";

export interface RadioOption {
  /** Submitted with the form and passed to `onChange`; unique in the group. */
  readonly id: string;
  /** The visible label, beside the circle. */
  readonly label: string;
  /** Help text for this option, below its label. */
  readonly description?: string;
  readonly isDisabled?: boolean;
}

export type RadioGroupProps = Omit<
  AriaRadioGroupProps,
  | "children"
  | "className"
  | "style"
  | "render"
  | "isInvalid"
  | "validationBehavior"
  | "orientation"
> &
  FieldMessagesProps & {
    /** The group's visible label, above the options, such as "Pricing". */
    readonly label: string;
    readonly options: readonly RadioOption[];
    /** Layout only, such as a margin. */
    readonly className?: string;
  };

export function RadioGroup({
  label,
  options,
  description,
  errorMessage,
  validationMessages,
  className,
  ...props
}: RadioGroupProps) {
  assertValidationMessages(
    { isRequired: props.isRequired },
    validationMessages,
    "RadioGroup",
  );
  return (
    <AriaRadioGroup
      {...props}
      validationBehavior="native"
      isInvalid={errorMessage ? true : undefined}
      className={cx("grid min-w-0 gap-2", className)}
    >
      <FormField
        label={label}
        description={description}
        errorMessage={errorMessage}
        validationMessages={validationMessages}
      >
        <div className="grid min-w-0 gap-3">
          {options.map((option) => (
            <RadioField
              key={option.id}
              value={option.id}
              isDisabled={option.isDisabled}
              className="grid min-w-0 gap-1"
            >
              <RadioButton
                className={cx(
                  "group flex min-h-6 w-fit max-w-full items-start gap-3 rounded text-base text-fg data-disabled:cursor-not-allowed data-disabled:opacity-50",
                  FOCUS_RING_CLASSES,
                )}
              >
                {/* One line of text tall, so the circle sits on the first line. */}
                <span className="flex h-6 shrink-0 items-center">
                  <span className={RADIO_CIRCLE_CLASSES}>
                    <span className={RADIO_DOT_CLASSES} />
                  </span>
                </span>
                <span className="min-w-0 wrap-anywhere">
                  {requireText(option.label, "A RadioGroup option label")}
                </span>
              </RadioButton>
              {option.description ? (
                <Text
                  slot="description"
                  className={cx(FIELD_HINT_CLASSES, "ps-9")}
                >
                  {option.description}
                </Text>
              ) : null}
            </RadioField>
          ))}
        </div>
      </FormField>
    </AriaRadioGroup>
  );
}
