"use client";

import { useId } from "react";
import {
  Input as AriaInput,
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

// A one-line text field (docs/UI.md, Forms; D-028). React Aria's TextField
// labels the input, ties the help text, the error and the character count
// to it with `aria-describedby`, and checks it the browser's way: the
// error appears when the person leaves a field they changed, or submits the
// form, never on each keystroke, and submitting moves focus to the first
// field with an error. The field never clears what the person typed.

export const INPUT_TYPES = [
  "text",
  "email",
  "url",
  "tel",
  "search",
  "password",
] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export type InputProps = Omit<
  AriaTextFieldProps,
  | "children"
  | "className"
  | "style"
  | "render"
  | "type"
  | "isInvalid"
  | "validationBehavior"
> &
  FieldMessagesProps & {
    /** The visible label, above the field. */
    readonly label: string;
    /** Default `text`. `email` and `url` need a `typeMismatch` message. */
    readonly type?: InputType;
    /** A short example, such as "name@example.com"; never instead of the label. */
    readonly placeholder?: string;
    /**
     * Shows a count below the field, such as `(count) => \`${count} of 60
     * characters\``, translated by the caller. Pair it with `maxLength`.
     */
    readonly characterCount?: (count: number) => string;
    /** Layout only, such as a margin or a width. */
    readonly className?: string;
  };

export function Input({
  label,
  description,
  errorMessage,
  validationMessages,
  type = "text",
  placeholder,
  characterCount,
  className,
  ...props
}: InputProps) {
  assertValidationMessages(
    {
      isRequired: props.isRequired,
      minLength: props.minLength,
      pattern: props.pattern,
      type,
    },
    validationMessages,
    "Input",
  );
  const countId = useId();
  const count = useCharacterCount(props);

  return (
    <AriaTextField
      {...props}
      type={type}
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
        <AriaInput
          placeholder={placeholder}
          className={FIELD_CONTROL_CLASSES}
        />
      </FormField>
    </AriaTextField>
  );
}
