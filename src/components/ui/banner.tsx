import type { ReactNode } from "react";

import { cx } from "@/lib/class-names";

import { DangerIcon, InfoIcon, SuccessIcon, WarningIcon } from "./icons";

// A page-level message, such as "This item failed a new scan" at the top of
// the library (docs/UI.md). Each tone has its own icon shape as well as its
// color, and the text says what happened, so color is never the only cue.

export const BANNER_TONES = ["info", "success", "warning", "danger"] as const;
export type BannerTone = (typeof BANNER_TONES)[number];

/**
 * The tint and the icon color per tone. The text stays `fg`, and links in
 * it keep the link color; both, and the focus ring, are contrast-checked on
 * every tint (src/lib/design-tokens.ts).
 */
export const BANNER_TONE_CLASSES: Record<
  BannerTone,
  { readonly box: string; readonly icon: string }
> = {
  info: { box: "bg-info-bg", icon: "text-info-fg" },
  success: { box: "bg-success-bg", icon: "text-success-fg" },
  warning: { box: "bg-warning-bg", icon: "text-warning-fg" },
  danger: { box: "bg-danger-bg", icon: "text-danger-fg" },
};

const TONE_ICONS: Record<BannerTone, typeof InfoIcon> = {
  info: InfoIcon,
  success: SuccessIcon,
  warning: WarningIcon,
  danger: DangerIcon,
};

export interface BannerProps {
  /** Default `info`. */
  readonly tone?: BannerTone;
  /** A short summary in bold, such as "Payouts are paused". */
  readonly title?: string;
  /** What happened and what to do about it. */
  readonly children: ReactNode;
  /** One next step, such as a Link or a Button. */
  readonly action?: ReactNode;
  /**
   * True for a banner that appears after the page loaded, such as after a
   * save: screen readers then announce it, at once for `warning` and
   * `danger` (`role="alert"`), politely otherwise (`role="status"`). Leave
   * false for a banner that is part of the page from the start.
   */
  readonly announce?: boolean;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function Banner({
  tone = "info",
  title,
  children,
  action,
  announce = false,
  className,
}: BannerProps) {
  const ToneIcon = TONE_ICONS[tone];
  const urgent = tone === "warning" || tone === "danger";
  return (
    <div
      role={announce ? (urgent ? "alert" : "status") : undefined}
      className={cx(
        "flex min-w-0 gap-3 rounded border border-border p-4 text-fg",
        BANNER_TONE_CLASSES[tone].box,
        className,
      )}
    >
      <ToneIcon className={cx("mt-1 size-4", BANNER_TONE_CLASSES[tone].icon)} />
      <div className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
