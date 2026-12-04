"use client";

import { useState, type ReactNode } from "react";
import {
  FieldError,
  FieldErrorContext,
  type ValidationResult,
} from "react-aria-components/FieldError";
import { Label, LabelContext } from "react-aria-components/Label";
import { Provider } from "react-aria-components/slots";
import { Text, TextContext } from "react-aria-components/Text";

import { cx } from "@/lib/class-names";
import { fieldErrorText, type ValidationMessages } from "@/lib/form-validation";
import { requireText } from "@/lib/required-text";

import {
  FIELD_ERROR_CLASSES,
  FIELD_HINT_CLASSES,
  FIELD_LABEL_CLASSES,
} from "./field-styles";
import { DangerIcon } from "./icons";

// The frame every form field shares (docs/UI.md, Forms; D-028): the label
// above the control, then help text and the error below it. FormField sits
// inside a React Aria field (TextField, Select, ComboBox, RadioGroup, ...),
// which gives the label, help text and error their ids and ties them to the
// control: `aria-labelledby` or `for` for the label, `aria-describedby` for
// the help text and the error. A control React Aria has no field for (the
// price Slider's thumbs, FileUpload) wraps it in FieldContext with ids it
// ties to the control itself.

export interface FieldMessagesProps {
  /** Help text below the control, such as "Shown on the listing card". */
  readonly description?: string;
  /**
   * An error the caller sets, such as one the server sent back. While it is
   * set the field is invalid and shows it; clear it when the person changes
   * the value. Errors from the browser's own checks and from `validate`
   * appear by themselves when the field loses focus or the form is
   * submitted.
   */
  readonly errorMessage?: string;
  /** Translated messages for the browser's checks (required, too short, not an email address). */
  readonly validationMessages?: ValidationMessages;
}

/**
 * Help text and the error, below a control. `aside` sits at the end of the
 * help text's line, such as a character count.
 */
export function FieldMessages({
  description,
  errorMessage,
  validationMessages,
  aside,
}: FieldMessagesProps & { readonly aside?: ReactNode }) {
  return (
    <>
      {description || aside ? (
        <div className="flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-1">
          {description ? (
            <Text slot="description" className={FIELD_HINT_CLASSES}>
              {description}
            </Text>
          ) : null}
          {aside}
        </div>
      ) : null}
      <FieldError className={FIELD_ERROR_CLASSES}>
        {(validation) => {
          const text = fieldErrorText(
            validation,
            errorMessage,
            validationMessages,
          );
          if (text === null) return null;
          return (
            <>
              {/* As tall as one line of text-sm, so the icon sits on the first line. */}
              <span className="flex h-5 shrink-0 items-center">
                <DangerIcon className="size-4" />
              </span>
              <span className="min-w-0">{text}</span>
            </>
          );
        }}
      </FieldError>
    </>
  );
}

export interface FormFieldProps extends FieldMessagesProps {
  /** The visible label, above the control. */
  readonly label: string;
  /** The control, such as React Aria's Input inside a TextField. */
  readonly children: ReactNode;
  /** At the end of the help text's line, such as a character count. */
  readonly aside?: ReactNode;
  /** Layout only, such as a margin. */
  readonly labelClassName?: string;
}

/** A label above the control, help text and the error below it. */
export function FormField({
  label,
  children,
  labelClassName,
  ...messages
}: FormFieldProps) {
  return (
    <>
      <Label className={cx(FIELD_LABEL_CLASSES, labelClassName)}>
        {requireText(label, "The field label")}
      </Label>
      {children}
      <FieldMessages {...messages} />
    </>
  );
}

/** The validity React Aria reports for an error the caller set. */
const CUSTOM_ERROR: ValidityState = {
  badInput: false,
  customError: true,
  patternMismatch: false,
  rangeOverflow: false,
  rangeUnderflow: false,
  stepMismatch: false,
  tooLong: false,
  tooShort: false,
  typeMismatch: false,
  valid: false,
  valueMissing: false,
};

/**
 * Gives FormField's pieces the ids a control without a React Aria field
 * ties to itself: `labelId` for `aria-labelledby`, and `descriptionId` and
 * `errorId` for `aria-describedby`. A React Aria field inside, such as the
 * Slider's group, gives its label its own id instead. The error shows while
 * `errorMessage` is set.
 */
export function FieldContext({
  labelId,
  descriptionId,
  errorId,
  errorMessage,
  children,
}: {
  readonly labelId: string;
  readonly descriptionId: string;
  readonly errorId: string;
  readonly errorMessage?: string;
  readonly children: ReactNode;
}) {
  const validation: ValidationResult | null = errorMessage
    ? {
        isInvalid: true,
        validationErrors: [errorMessage],
        validationDetails: CUSTOM_ERROR,
      }
    : null;
  return (
    <Provider
      values={[
        [LabelContext, { id: labelId, elementType: "span" }],
        [
          TextContext,
          {
            slots: {
              description: { id: descriptionId },
              errorMessage: { id: errorId },
            },
          },
        ],
        [FieldErrorContext, validation],
      ]}
    >
      {children}
    </Provider>
  );
}

/** The `aria-describedby` value for a FieldContext control: the help text and the error that are shown. */
export function describedBy(
  ids: readonly (string | false | null | undefined)[],
): string | undefined {
  const value = ids.filter(Boolean).join(" ");
  return value === "" ? undefined : value;
}

/**
 * The length of a text field's value for its character count, whether the
 * caller controls the value or not. Wrap the field's `onChange` with the
 * returned handler.
 */
export function useCharacterCount({
  value,
  defaultValue,
  onChange,
}: {
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onChange?: (value: string) => void;
}): { readonly length: number; readonly onChange: (value: string) => void } {
  const [typedLength, setTypedLength] = useState(
    () => (defaultValue ?? "").length,
  );
  return {
    // UTF-16 code units, as the browser counts them for `maxLength`.
    length: value === undefined ? typedLength : value.length,
    onChange: (next) => {
      setTypedLength(next.length);
      onChange?.(next);
    },
  };
}

/**
 * The character count at the end of the help text's line, such as "42 of
 * 160 characters". It updates as the person types, but isn't an error and
 * isn't announced on each keystroke: the field's `aria-describedby` points
 * to it, so screen readers read it with the field.
 */
export function CharacterCount({
  id,
  text,
}: {
  readonly id: string;
  readonly text: string;
}) {
  return (
    <span id={id} className="ms-auto text-sm text-fg-muted tabular-nums">
      {requireText(text, "The character count")}
    </span>
  );
}
