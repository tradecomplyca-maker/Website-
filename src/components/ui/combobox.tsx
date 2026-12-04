"use client";

import {
  Button as AriaButton,
  ComboBox as AriaComboBox,
  Input as AriaInput,
  ListBox,
  ListBoxItem,
  Popover,
  type ComboBoxProps as AriaComboBoxProps,
  type Key,
} from "react-aria-components/ComboBox";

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
import { FLOATING_LAYER_STYLE, useFloatingContainer } from "./overlay-layer";

// A text field that searches a long list, such as the 41 departments
// (docs/UI.md; D-028). Typing filters the list to the options that contain
// the text, ignoring case and accents; arrow keys move through the matches
// while focus stays in the field, Enter chooses, Escape closes the list and
// then clears the text. React Aria announces how many options match. Only
// an option from the list can be chosen, and the form submits its `id`.

export interface ComboboxOption {
  /** Submitted with the form and passed to `onChange`; unique in the list. */
  readonly id: string;
  /** What the person sees and searches, translated by the caller. */
  readonly label: string;
  readonly isDisabled?: boolean;
}

export type ComboboxProps = Omit<
  AriaComboBoxProps<ComboboxOption>,
  | "children"
  | "className"
  | "style"
  | "render"
  | "items"
  | "defaultItems"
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
  | "allowsCustomValue"
  | "allowsEmptyCollection"
  | "formValue"
> &
  FieldMessagesProps & {
    /** The visible label, above the field. */
    readonly label: string;
    /** Every option; the field filters them as the person types. */
    readonly options: readonly ComboboxOption[];
    /** A short hint such as "Type to search"; never instead of the label. */
    readonly placeholder?: string;
    /** Names the button that opens the full list, such as "Show all departments". */
    readonly toggleLabel: string;
    /** Shown in the list when nothing matches, such as "No departments match". */
    readonly noResultsLabel: string;
    /** The chosen option's `id`, when the caller controls it. */
    readonly value?: string | null;
    readonly defaultValue?: string | null;
    readonly onChange?: (value: string | null) => void;
    /** Layout only, such as a margin or a width. */
    readonly className?: string;
  };

export function Combobox({
  label,
  options,
  placeholder,
  toggleLabel,
  noResultsLabel,
  description,
  errorMessage,
  validationMessages,
  value,
  defaultValue,
  onChange,
  className,
  ...props
}: ComboboxProps) {
  assertValidationMessages(
    { isRequired: props.isRequired },
    validationMessages,
    "Combobox",
  );
  const emptyText = requireText(noResultsLabel, "The Combobox noResultsLabel");
  const container = useFloatingContainer();

  return (
    <AriaComboBox
      {...props}
      defaultItems={options}
      value={value}
      defaultValue={defaultValue}
      onChange={(key: Key | null) =>
        onChange?.(key === null ? null : String(key))
      }
      disabledKeys={options
        .filter((option) => option.isDisabled)
        .map((option) => option.id)}
      formValue="key"
      allowsEmptyCollection
      validationBehavior="native"
      isInvalid={errorMessage ? true : undefined}
      className={cx("group grid min-w-0 gap-2", className)}
    >
      <FormField
        label={label}
        description={description}
        errorMessage={errorMessage}
        validationMessages={validationMessages}
      >
        <div className="relative min-w-0">
          <AriaInput
            placeholder={placeholder}
            className={cx(FIELD_CONTROL_CLASSES, "pe-11")}
          />
          {/* Opens the whole list for a pointer. Keyboard users press the
              arrow keys in the field instead, so React Aria leaves it out
              of the tab order. */}
          <AriaButton
            aria-label={requireText(toggleLabel, "The Combobox toggleLabel")}
            className="absolute inset-y-0 end-0 flex min-w-10 items-center justify-center rounded-e text-fg-muted data-disabled:cursor-not-allowed data-hovered:text-fg pointer-coarse:min-w-11"
          >
            <ChevronDownIcon />
          </AriaButton>
        </div>
      </FormField>
      <Popover
        // Like Tooltip (D-029): on the dropdown layer, and inside a Dialog
        // or Sheet in its panel. The list is non-modal, so focus stays in
        // the field and there is no full-screen element under it.
        UNSTABLE_portalContainer={container}
        style={FLOATING_LAYER_STYLE}
        className={LIST_POPOVER_CLASSES}
      >
        <ListBox
          className="grid gap-1 outline-none"
          renderEmptyState={() => (
            <p className="px-3 py-2 text-base text-fg-muted">{emptyText}</p>
          )}
        >
          {(option: ComboboxOption) => (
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
    </AriaComboBox>
  );
}
