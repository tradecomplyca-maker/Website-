import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { CheckIcon } from "./icons";

// Where the reader is in a fixed series of steps, such as the six steps of
// the listing wizard (docs/UI.md; D-030). An ordered list: screen readers
// hear how many steps there are and which one this is. The current step is
// marked `aria-current="step"`, which they announce as "current step", and
// each completed step ends with the caller's hidden "Completed" text. On
// screen, no state relies on color alone: a completed step shows a check
// mark, the current one a filled marker and a heavier label, and an
// upcoming one an outlined marker. Steps stack on phones and sit in a row
// from the `md` breakpoint. A Server Component.

export const STEP_STATUSES = ["complete", "current", "upcoming"] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

/** The status of the step at `index` (from 0) while `currentStep` is the current one. */
export function stepStatus(index: number, currentStep: number): StepStatus {
  if (index < currentStep) return "complete";
  return index === currentStep ? "current" : "upcoming";
}

/**
 * The marker per status. Every text color sits on a background it is
 * contrast-checked against (src/lib/design-tokens.ts): `fg` on `canvas`,
 * `accent-fg` on `accent` and `fg-muted` on `canvas`; the accent edge is
 * a non-text color, checked at 3:1.
 */
export const STEP_MARKER_CLASSES: Record<StepStatus, string> = {
  complete: "border-accent bg-canvas text-fg",
  current: "border-accent bg-accent text-accent-fg",
  upcoming: "border-border-strong bg-canvas text-fg-muted",
};

export const STEP_LABEL_CLASSES: Record<StepStatus, string> = {
  complete: "text-fg",
  current: "font-semibold text-fg",
  upcoming: "text-fg-muted",
};

export interface StepperProps {
  /** Names the list, such as "Listing steps". */
  readonly label: string;
  /** Each step's name, in order, such as "Pricing and license". */
  readonly steps: readonly string[];
  /** The index of the current step, from 0. */
  readonly currentStep: number;
  /** Read after each completed step's name, such as "Completed"; not shown. */
  readonly completedLabel: string;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function Stepper({
  label,
  steps,
  currentStep,
  completedLabel,
  className,
}: StepperProps) {
  if (
    !Number.isInteger(currentStep) ||
    currentStep < 0 ||
    currentStep >= steps.length
  ) {
    throw new Error(
      `The Stepper currentStep must be the index of one of its ${steps.length} steps; got ${currentStep}.`,
    );
  }
  const completed = requireText(completedLabel, "The Stepper completedLabel");
  return (
    <ol
      aria-label={requireText(label, "The Stepper label")}
      className={cx(
        "grid min-w-0 gap-3 md:auto-cols-fr md:grid-flow-col md:gap-4",
        className,
      )}
    >
      {steps.map((step, index) => {
        const status = stepStatus(index, currentStep);
        return (
          <li
            key={index}
            aria-current={status === "current" ? "step" : undefined}
            data-status={status}
            className="flex min-w-0 items-start gap-3 md:flex-col md:gap-2"
          >
            {/* The number repeats the list's own order, so it is hidden. */}
            <span
              aria-hidden="true"
              className={cx(
                "flex size-8 shrink-0 items-center justify-center rounded border text-sm font-medium",
                STEP_MARKER_CLASSES[status],
              )}
            >
              {status === "complete" ? <CheckIcon /> : index + 1}
            </span>
            <span
              className={cx(
                "min-w-0 pt-1 text-sm wrap-anywhere md:pt-0",
                STEP_LABEL_CLASSES[status],
              )}
            >
              {requireText(step, "A Stepper step")}
              {status === "complete" ? (
                <>
                  {" "}
                  <span className="sr-only">{completed}</span>
                </>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
