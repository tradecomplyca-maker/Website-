import type { ReactNode } from "react";

import { cx } from "@/lib/class-names";

// The few icons the UI primitives draw themselves, as inline SVG: no icon
// font, no request, nothing to load. All on a 24 px grid with 2 px rounded
// strokes in the current text color, so they match each other and the text
// beside them. Icons are always decorative here (`aria-hidden`): the text
// next to them, or the label of the control around them, says what they
// mean. Arrows and chevrons that point along the reading direction flip in
// right-to-left languages.

export interface IconProps {
  /** Size and layout only, such as `size-5`; the color comes from the text. Default `size-4`. */
  readonly className?: string;
}

function Icon({
  className,
  children,
}: IconProps & { readonly children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cx("shrink-0", className ?? "size-4")}
    >
      {children}
    </svg>
  );
}

/** A box with an arrow leaving it: the link opens another site in a new tab. */
export function ExternalLinkIcon({ className }: IconProps) {
  return (
    <Icon className={cx("rtl:-scale-x-100", className ?? "size-4")}>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Icon>
  );
}

/** A chevron pointing toward the end of the line (right, or left in right-to-left languages). */
export function ChevronEndIcon({ className }: IconProps) {
  return (
    <Icon className={cx("rtl:-scale-x-100", className ?? "size-4")}>
      <path d="m9 6 6 6-6 6" />
    </Icon>
  );
}

/**
 * A chevron pointing down: a menu or a list opens below the button
 * (DropdownMenu, Select, Combobox).
 */
export function ChevronDownIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  );
}

/** A check mark: a checked box or the chosen option in a list. */
export function CheckIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  );
}

/** An arrow rising out of a tray: add files (FileUpload). */
export function UploadIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    </Icon>
  );
}

export function InfoIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </Icon>
  );
}

export function SuccessIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </Icon>
  );
}

export function WarningIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M10.3 4.2 2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4" />
      <path d="M12 17h.01" />
    </Icon>
  );
}

export function DangerIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6" />
      <path d="m15 9-6 6" />
    </Icon>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </Icon>
  );
}

export function PlusIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Icon>
  );
}

/** A dash: a box that is partly checked, such as "Select all" when some rows are (Table). */
export function MinusIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M5 12h14" />
    </Icon>
  );
}

/** Two sheets, one over the other: copy to the clipboard (CodeBlock). */
export function CopyIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="8" y="8" width="14" height="14" rx="2" />
      <path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" />
    </Icon>
  );
}

/** An arrow pointing up: a column sorted in ascending order (Table). */
export function ArrowUpIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </Icon>
  );
}

/** An arrow pointing down: a column sorted in descending order (Table). */
export function ArrowDownIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </Icon>
  );
}

/** Arrows up and down: a column that can be sorted but isn't (Table). */
export function ArrowUpDownIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="m21 16-4 4-4-4" />
      <path d="M17 20V4" />
      <path d="m3 8 4-4 4 4" />
      <path d="M7 4v16" />
    </Icon>
  );
}
