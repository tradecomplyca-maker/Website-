"use client";

import type { Key } from "react-aria-components/ListBox";
import {
  Button as AriaButton,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  type SelectProps as AriaSelectProps,
} from "react-aria-components/Select";
import {
  Input as AriaInput,
  TextField as AriaTextField,
} from "react-aria-components/TextField";

import { cx } from "@/lib/class-names";
import { assertValidationMessages } from "@/lib/form-validation";
import { requireText } from "@/lib/required-text";

import {
  FIELD_CONTROL_CLASSES,
  LIST_OPTION_CLASSES,
  LIST_POPOVER_CLASSES,
} from "./field-styles";
import { FormField, type FieldMessagesProps } from "./form-field";
import { CheckIcon, ChevronDownIcon } from "./icons";
import {
  FLOATING_LAYER_STYLE,
  useModalPopoverContainer,
} from "./overlay-layer";

// A choice from a short list, such as a license (docs/UI.md; D-028). For a
// long list a person searches, such as departments, use Combobox. React
// Aria's Select is a button that opens a list: arrow keys, Home, End and
// typing a letter move through it, Enter or Space chooses, Escape closes
// it, and the list carries the field's label. It also renders a hidden
// native select, so the form submits the chosen option's `id` and the
// browser's `required` check works, and submitting moves focus to it.

export interface SelectOption {
  /** Submitted with the form and passed to `onChange`; unique in the list. */
  readonly id: string;
  /** What the person sees, translated by the caller. */
  readonly label: string;
  readonly isDisabled?: boolean;
}

export type SelectProps = Omit<
  AriaSelectProps<SelectOption>,
  | "children"
  | "className"
  | "style"
  | "render"
  | "items"
  | "placeholder"
  | "isInvalid"
  | "validationBehavior"
  | "selectionMode"
  | "selectedKey"
  | "defaultSelectedKey"
  | "onSelectionChange"
  | "disabledKeys"
  | "value"
  | "defaultValue"
  | "onChange"
> &
  FieldMessagesProps & {
    /** The visible label, above the button. */
    readonly label: string;
    readonly options: readonly SelectOption[];
    /** Shown until something is chosen, such as "Choose a license". */
    readonly placeholder: string;
    /** The chosen option's `id`, when the caller controls it. */
    readonly value?: string | null;
    readonly defaultValue?: string | null;
    readonly onChange?: (value: string | null) => void;
    /**
     * Shows the choice as a read-only text field that is still focusable
     * and still submits the `id` with the form. React Aria's Select has no
     * read-only mode, and a button that opens nothing would mislead.
     */
    readonly isReadOnly?: boolean;
    /** Layout only, such as a margin or a width. */
    readonly className?: string;
  };

function optionId(key: Key | null): string | null {
  return key === null ? null : String(key);
}

export function Select({
  label,
  options,
  placeholder,
  description,
  errorMessage,
  validationMessages,
  value,
  defaultValue,
  onChange,
  isReadOnly = false,
  className,
  ...props
}: SelectProps) {
  assertValidationMessages(
    { isRequired: props.isRequired },
    validationMessages,
    "Select",
  );
  // Called before the read-only branch, as hooks must be.
  const container = useModalPopoverContainer();
  const field = {
    label,
    description,
    errorMessage,
    validationMessages,
  };

  if (isReadOnly) {
    const chosen = options.find(
      (option) => option.id === (value === undefined ? defaultValue : value),
    );
    return (
      <AriaTextField
        isReadOnly
        isDisabled={props.isDisabled}
        isInvalid={errorMessage ? true : undefined}
        value={chosen?.label ?? ""}
        className={cx("group grid min-w-0 gap-2", className)}
      >
        <FormField {...field}>
          <AriaInput className={FIELD_CONTROL_CLASSES} />
        </FormField>
        {props.name && chosen && !props.isDisabled ? (
          <input type="hidden" name={props.name} value={chosen.id} />
        ) : null}
      </AriaTextField>
    );
  }

  return (
    <AriaSelect
      {...props}
      placeholder={requireText(placeholder, "The Select placeholder")}
      value={value}
      defaultValue={defaultValue}
      onChange={(key: Key | null) => onChange?.(optionId(key))}
      disabledKeys={options
        .filter((option) => option.isDisabled)
        .map((option) => option.id)}
      validationBehavior="native"
      isInvalid={errorMessage ? true : undefined}
      className={cx("group grid min-w-0 gap-2", className)}
    >
      <FormField {...field}>
        <AriaButton
          className={cx(
            FIELD_CONTROL_CLASSES,
            "flex items-start justify-between gap-2 text-start",
          )}
        >
          <SelectValue className="min-w-0 wrap-anywhere data-placeholder:text-fg-muted" />
          {/* One line of text tall, so the chevron stays on the first line. */}
          <span className="flex h-6 shrink-0 items-center text-fg-muted">
            <ChevronDownIcon />
          </span>
        </AriaButton>
      </FormField>
      <Popover
        // Like Popover and DropdownMenu (D-029): on the dropdown layer, and
        // in a container that declares the layer for the full-screen
        // element React Aria puts under a modal list to catch clicks
        // outside it; inside a Dialog or Sheet, in its panel.
        UNSTABLE_portalContainer={container}
        style={FLOATING_LAYER_STYLE}
        className={LIST_POPOVER_CLASSES}
      >
        <ListBox items={options} className="grid gap-1 outline-none">
          {(option) => (
            <ListBoxItem
              id={option.id}
              textValue={option.label}
              className={LIST_OPTION_CLASSES}
            >
              {({ isSelected }) => (
                <>
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {option.label}
                  </span>
                  {isSelected ? (
                    <span className="flex h-6 shrink-0 items-center">
                      <CheckIcon />
                    </span>
                  ) : null}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
