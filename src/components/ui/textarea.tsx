"use client";

import { useId } from "react";
import {
  TextArea as AriaTextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components/TextField";

import { cx } from "@/lib/class-names";
import { assertValidationMessages } from "@/lib/form-validation";

import { FIELD_CONTROL_CLASSES } from "./field-styles";
import {
  CharacterCount,
  describedBy,
  FormField,
  useCharacterCount,
  type FieldMessagesProps,
} from "./form-field";

// A text field for several lines, such as a listing's summary (docs/UI.md,
// Forms; D-028). It behaves like Input: errors when a changed field loses
// focus or the form is submitted, help text, error and character count tied
// to it with `aria-describedby`, and what the person typed is kept. It
// grows downwards only: the person can make it taller, never wider than its
// column.

export type TextareaProps = Omit<
  AriaTextFieldProps,
  | "children"
  | "className"
  | "style"
  | "render"
  | "type"
  | "pattern"
  | "isInvalid"
  | "validationBehavior"
> &
  FieldMessagesProps & {
    /** The visible label, above the field. */
    readonly label: string;
    /** Lines of text shown before it scrolls; default 4. */
    readonly rows?: number;
    /** A short example; never instead of the label. */
    readonly placeholder?: string;
    /**
     * Shows a count below the field, such as `(count) => \`${count} of 160
     * characters\``, translated by the caller. Pair it with `maxLength`.
     */
    readonly characterCount?: (count: number) => string;
    /** Layout only, such as a margin or a width. */
    readonly className?: string;
  };

export function Textarea({
  label,
  description,
  errorMessage,
  validationMessages,
  rows = 4,
  placeholder,
  characterCount,
  className,
  ...props
}: TextareaProps) {
  assertValidationMessages(
    { isRequired: props.isRequired, minLength: props.minLength },
    validationMessages,
    "Textarea",
  );
  const countId = useId();
  const count = useCharacterCount(props);

  return (
    <AriaTextField
      {...props}
      validationBehavior="native"
      isInvalid={errorMessage ? true : undefined}
      onChange={count.onChange}
      aria-describedby={describedBy([
        props["aria-describedby"],
        characterCount && countId,
      ])}
      className={cx("grid min-w-0 gap-2", className)}
    >
      <FormField
        label={label}
        description={description}
        errorMessage={errorMessage}
        validationMessages={validationMessages}
        aside={
          characterCount ? (
            <CharacterCount id={countId} text={characterCount(count.length)} />
          ) : null
        }
      >
        <AriaTextArea
          rows={rows}
          placeholder={placeholder}
          className={cx(FIELD_CONTROL_CLASSES, "resize-y")}
        />
      </FormField>
    </AriaTextField>
  );
}
