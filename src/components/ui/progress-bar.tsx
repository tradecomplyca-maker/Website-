"use client";

import { Label } from "react-aria-components/Label";
import { ProgressBar as AriaProgressBar } from "react-aria-components/ProgressBar";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

// A progress bar for work that takes a while, such as an upload or a scan
// (docs/UI.md). React Aria gives it the `progressbar` role, labels it with
// the visible label, and sets the value and its text (`aria-valuenow`,
// `aria-valuetext`); without a value it is indeterminate.

export interface ProgressBarProps {
  /** The visible label, such as "Uploading files". */
  readonly label: string;
  /** Leave out while the amount of work is unknown. */
  readonly value?: number;
  /** Default 0. */
  readonly minValue?: number;
  /** Default 100. */
  readonly maxValue?: number;
  /**
   * The value as text, shown and announced, such as "3 of 5 files".
   * Default: the percentage, formatted for the user's locale.
   */
  readonly valueLabel?: string;
  /** Layout only, such as a width or margin. */
  readonly className?: string;
}

export function ProgressBar({
  label,
  value,
  minValue = 0,
  maxValue = 100,
  valueLabel,
  className,
}: ProgressBarProps) {
  const isIndeterminate = value === undefined;
  return (
    <AriaProgressBar
      value={value}
      minValue={minValue}
      maxValue={maxValue}
      isIndeterminate={isIndeterminate}
      valueLabel={valueLabel}
      className={cx("grid min-w-0 gap-2", className)}
    >
      {({ percentage, valueText }) => (
        <>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <Label className="min-w-0 font-medium wrap-anywhere">
              {requireText(label, "The ProgressBar label")}
            </Label>
            {valueText ? (
              <span className="max-w-1/2 shrink-0 text-end text-fg-muted tabular-nums wrap-anywhere">
                {valueText}
              </span>
            ) : null}
          </div>
          {/* The track's edge and the fill are non-text colors with 3:1
              contrast against the canvas and a surface. */}
          <div className="h-2 overflow-hidden rounded border border-border-strong">
            <div
              className={cx(
                "h-full bg-accent",
                isIndeterminate && "w-full animate-pulse",
              )}
              style={
                isIndeterminate ? undefined : { inlineSize: `${percentage}%` }
              }
            />
          </div>
        </>
      )}
    </AriaProgressBar>
  );
}
