"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "react-aria-components/I18nProvider";
import {
  Label,
  Slider as AriaSlider,
  SliderFill,
  SliderThumb,
  SliderTrack,
} from "react-aria-components/Slider";

import { cx } from "@/lib/class-names";
import {
  assertMinorUnits,
  formatMinorUnits,
  formatMinorUnitsRange,
} from "@/lib/minor-units";
import { requireText } from "@/lib/required-text";

import { FIELD_LABEL_CLASSES, FOCUS_RING_CLASSES } from "./field-styles";
import {
  describedBy,
  FieldContext,
  FieldMessages,
  type FieldMessagesProps,
} from "./form-field";

// A price range, such as the search filter's "Price" (docs/UI.md; D-028):
// two thumbs on one track, for the lowest and the highest price. Every
// value is an integer number of minor units (cents for USD), never a float
// (.claude/rules/payments.md), and is shown in the person's locale with
// Intl, like every other price. Each thumb is a native range input, hidden
// but focusable: arrow keys move it one step, Page Up and Page Down a
// tenth of the range, Home and End to its limit, and the two never cross.
// Screen readers hear each thumb's name and its price, such as "Lowest
// price, $10.00". The form submits each thumb's value in minor units.

export type PriceRange = readonly [low: number, high: number];

export interface SliderProps extends Omit<
  FieldMessagesProps,
  "validationMessages"
> {
  /** The visible label, above the track, such as "Price". */
  readonly label: string;
  /** Names the low thumb for screen readers, such as "Lowest price". */
  readonly lowLabel: string;
  /** Names the high thumb, such as "Highest price". */
  readonly highLabel: string;
  /** The ISO 4217 currency of every value, such as "USD". */
  readonly currency: string;
  /** The lowest price on the track, in minor units. */
  readonly minValue: number;
  /** The highest price on the track, in minor units. */
  readonly maxValue: number;
  /** How far one arrow key press moves a thumb, in minor units; default 100 (one dollar). */
  readonly step?: number;
  /** The chosen range in minor units, when the caller controls it. */
  readonly value?: PriceRange;
  /** Default: the whole track. */
  readonly defaultValue?: PriceRange;
  /** Called while a thumb moves. */
  readonly onChange?: (value: PriceRange) => void;
  /** Called when a thumb is let go: the moment to search again. */
  readonly onChangeEnd?: (value: PriceRange) => void;
  /** Form field names for the low and the high value. */
  readonly names?: { readonly low: string; readonly high: string };
  readonly isDisabled?: boolean;
  /** Shows the range without thumbs; the form still submits it. */
  readonly isReadOnly?: boolean;
  /** Layout only, such as a margin or a width. */
  readonly className?: string;
}

function toRange(value: number | number[]): PriceRange {
  const [low = 0, high = low] = Array.isArray(value) ? value : [value];
  return [low, high];
}

function percent(value: number, minValue: number, maxValue: number): number {
  return ((value - minValue) / (maxValue - minValue)) * 100;
}

/** The rail the thumbs run along; a non-text color with 3:1 contrast on the canvas and a surface. */
const RAIL_CLASSES =
  "absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded bg-border-strong";

const THUMB_CLASSES = cx(
  "top-1/2 size-6 rounded-full border border-canvas bg-accent shadow-sm data-disabled:opacity-50",
  FOCUS_RING_CLASSES,
);

export function Slider({
  label,
  lowLabel,
  highLabel,
  currency,
  minValue,
  maxValue,
  step = 100,
  value,
  defaultValue,
  onChange,
  onChangeEnd,
  names,
  description,
  errorMessage,
  isDisabled = false,
  isReadOnly = false,
  className,
}: SliderProps) {
  assertMinorUnits(minValue, "The Slider minValue");
  assertMinorUnits(maxValue, "The Slider maxValue");
  assertMinorUnits(step, "The Slider step");
  if (minValue >= maxValue || step < 1) {
    throw new Error(
      "The Slider needs minValue below maxValue and a step of at least 1.",
    );
  }

  const { locale } = useLocale();
  const labelId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const lowInput = useRef<HTMLInputElement>(null);
  const highInput = useRef<HTMLInputElement>(null);
  const [ownValue, setOwnValue] = useState<PriceRange>(
    defaultValue ?? [minValue, maxValue],
  );
  const range = value ?? ownValue;
  for (const amount of range) assertMinorUnits(amount, "A Slider value");

  const format = (amount: number) => formatMinorUnits(amount, currency, locale);

  // React Aria reads each thumb's value to screen readers with
  // Intl.NumberFormat, which can't turn cents into dollars, so it would
  // say "1,000" for $10.00. Replace that text after every render with the
  // price; React only writes the attribute again when its own text
  // changes, and this runs straight after it does.
  useLayoutEffect(() => {
    lowInput.current?.setAttribute("aria-valuetext", format(range[0]));
    highInput.current?.setAttribute("aria-valuetext", format(range[1]));
  });

  const header = (
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <Label className={FIELD_LABEL_CLASSES}>
        {requireText(label, "The Slider label")}
      </Label>
      <span className="text-sm text-fg tabular-nums">
        {formatMinorUnitsRange(range[0], range[1], currency, locale)}
      </span>
    </div>
  );
  const messages = (
    <FieldMessages description={description} errorMessage={errorMessage} />
  );
  const describedIds = describedBy([
    description && descriptionId,
    errorMessage && errorId,
  ]);
  requireText(lowLabel, "The Slider lowLabel");
  requireText(highLabel, "The Slider highLabel");

  if (isReadOnly) {
    const start = percent(range[0], minValue, maxValue);
    const end = percent(range[1], minValue, maxValue);
    return (
      <FieldContext
        labelId={labelId}
        descriptionId={descriptionId}
        errorId={errorId}
        errorMessage={errorMessage}
      >
        <div
          role="group"
          aria-labelledby={labelId}
          aria-describedby={describedIds}
          data-readonly="true"
          className={cx("grid min-w-0 gap-2", className)}
        >
          {header}
          {/* The track as a picture: the range is in the text above. */}
          <div aria-hidden="true" className="relative mx-3 h-6">
            <div className={RAIL_CLASSES}>
              <div
                className="absolute h-full rounded bg-fg-muted"
                style={{
                  insetInlineStart: `${start}%`,
                  inlineSize: `${end - start}%`,
                }}
              />
            </div>
          </div>
          {names ? (
            <>
              <input type="hidden" name={names.low} value={range[0]} />
              <input type="hidden" name={names.high} value={range[1]} />
            </>
          ) : null}
          {messages}
        </div>
      </FieldContext>
    );
  }

  const update = (next: number | number[]) => {
    const nextRange = toRange(next);
    setOwnValue(nextRange);
    onChange?.(nextRange);
  };

  return (
    <FieldContext
      labelId={labelId}
      descriptionId={descriptionId}
      errorId={errorId}
      errorMessage={errorMessage}
    >
      <AriaSlider
        value={[...range]}
        onChange={update}
        onChangeEnd={(next) => onChangeEnd?.(toRange(next))}
        minValue={minValue}
        maxValue={maxValue}
        step={step}
        isDisabled={isDisabled}
        aria-describedby={describedIds}
        className={cx("grid min-w-0 gap-2", className)}
      >
        {header}
        {/* Inset by half a thumb, so a thumb at either end stays inside
            the field's box. */}
        <SliderTrack className="relative mx-3 h-6">
          <div className={RAIL_CLASSES}>
            <SliderFill className="rounded bg-accent" />
          </div>
          <SliderThumb
            index={0}
            aria-label={lowLabel}
            name={names?.low}
            isInvalid={Boolean(errorMessage)}
            inputRef={lowInput}
            className={THUMB_CLASSES}
          />
          <SliderThumb
            index={1}
            aria-label={highLabel}
            name={names?.high}
            isInvalid={Boolean(errorMessage)}
            inputRef={highInput}
            className={THUMB_CLASSES}
          />
        </SliderTrack>
        {messages}
      </AriaSlider>
    </FieldContext>
  );
}
