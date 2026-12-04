import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

// A spinning ring for loading states (docs/UI.md). It turns once and stops
// when the user prefers reduced motion (the global stylesheet), so the
// label, not the motion, carries the meaning.

export const SPINNER_SIZES = ["sm", "md", "lg"] as const;
export type SpinnerSize = (typeof SPINNER_SIZES)[number];

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  sm: "size-4",
  md: "size-6",
  lg: "size-8",
};

export type SpinnerProps = {
  /** Default `md`: 16, 24 or 32 px. */
  readonly size?: SpinnerSize;
  /** Layout only, such as a margin; the color comes from the text color. */
  readonly className?: string;
} & (
  | {
      /** Read to screen readers in a polite live region, such as "Loading results". */
      readonly label: string;
      readonly decorative?: never;
    }
  | {
      /** Only inside something that already says it is busy, such as a loading Button. */
      readonly decorative: true;
      readonly label?: never;
    }
);

function SpinnerGraphic({ size }: { readonly size: SpinnerSize }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cx("shrink-0 animate-spin", SIZE_CLASSES[size])}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth={3}
        opacity={0.25}
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Spinner(props: SpinnerProps) {
  const size = props.size ?? "md";
  if (props.decorative) {
    return (
      <span className={cx("inline-flex", props.className)}>
        <SpinnerGraphic size={size} />
      </span>
    );
  }
  return (
    <span role="status" className={cx("inline-flex", props.className)}>
      <SpinnerGraphic size={size} />
      <span className="sr-only">
        {requireText(props.label, "The Spinner label")}
      </span>
    </span>
  );
}
