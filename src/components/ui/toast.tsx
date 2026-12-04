"use client";

import { useCallback } from "react";
import {
  Text,
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastContent as AriaToastContent,
  UNSTABLE_ToastRegion as AriaToastRegion,
} from "react-aria-components/Toast";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { IconButton } from "./icon-button";
import { CloseIcon, DangerIcon, InfoIcon, SuccessIcon } from "./icons";
import type { ToastQueue, ToastTone } from "./toast-queue";

// Toasts (docs/UI.md, D-029): short messages after an action, such as
// "Draft saved". The region is a landmark that screen reader users reach
// with F6; each toast is announced when it appears (React Aria puts its
// text in an `alert` live region) and can be focused, read and closed with
// the keyboard. At most three show at once (./toast-queue.ts). On phones
// and tablets they sit at the bottom center, above the safe area and the
// sticky buy bar; from `lg` at the top inline end, below the header. The
// region declares `data-layout="toast"`, and while it shows, it tells the
// page and any open dialog how much of the screen it covers, so neither a
// submit or buy button nor a dialog's buttons end up under it.

/** The icon's color per tone; each is contrast-checked on the canvas. */
export const TOAST_TONE_CLASSES: Record<ToastTone, string> = {
  success: "text-success-fg",
  error: "text-danger-fg",
  info: "text-info-fg",
};

const TONE_ICONS: Record<ToastTone, typeof InfoIcon> = {
  success: SuccessIcon,
  error: DangerIcon,
  info: InfoIcon,
};

/**
 * Bottom center below `lg`: 16 px above the safe area and above the phone
 * buy bar, whose height the bar sets in `--bottom-bar-space`. From `lg`:
 * top inline end, 16 px below the header, whose height the header sets in
 * `--header-space`. `--toast-edge` tells the script below which edge the
 * toasts sit on.
 */
export const TOAST_REGION_CLASSES =
  "fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+var(--bottom-bar-space,0px)+var(--spacing)*4)] z-toast mx-auto flex max-w-toast flex-col gap-2 [--toast-edge:end] lg:start-auto lg:end-4 lg:top-[calc(var(--header-space,0px)+var(--spacing)*4)] lg:bottom-auto lg:mx-0 lg:w-full lg:[--toast-edge:start]";

const SPACE_VARIABLES = {
  start: "--toast-space-block-start",
  end: "--toast-space-block-end",
} as const;

/**
 * Publishes the band of the screen the toasts cover, from the edge they
 * sit on to their far side plus the gap between toasts, as
 * `--toast-space-block-end` (bottom) or `--toast-space-block-start` (top)
 * on `<html>`, and removes it once the last toast closes. The page's
 * bottom padding and the Dialog and Sheet panels use it.
 */
function useToastSpace() {
  return useCallback((region: HTMLDivElement | null) => {
    if (region === null) return;
    const root = document.documentElement;
    const update = () => {
      const style = getComputedStyle(region);
      const edge =
        style.getPropertyValue("--toast-edge").trim() === "start"
          ? "start"
          : "end";
      const box = region.getBoundingClientRect();
      const gap = Number.parseFloat(style.rowGap) || 0;
      const band =
        edge === "start" ? box.bottom + gap : root.clientHeight - box.top + gap;
      root.style.setProperty(SPACE_VARIABLES[edge], `${Math.ceil(band)}px`);
      root.style.removeProperty(
        SPACE_VARIABLES[edge === "start" ? "end" : "start"],
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(region);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      root.style.removeProperty(SPACE_VARIABLES.start);
      root.style.removeProperty(SPACE_VARIABLES.end);
    };
  }, []);
}

export interface ToastRegionProps {
  /** The page's toasts. Render one region per queue, once per page. */
  readonly queue: ToastQueue;
  /** Names the region landmark, such as "Notifications". */
  readonly label: string;
  /** Names each toast's close button, such as "Dismiss". */
  readonly closeLabel: string;
}

export function ToastRegion({ queue, label, closeLabel }: ToastRegionProps) {
  // Checked before any toast shows, so an empty string fails at once.
  const name = requireText(label, "The ToastRegion label");
  requireText(closeLabel, "The ToastRegion closeLabel");
  const publishSpace = useToastSpace();
  return (
    <AriaToastRegion
      ref={publishSpace}
      queue={queue}
      aria-label={name}
      data-layout="toast"
      className={TOAST_REGION_CLASSES}
    >
      {({ toast }) => {
        const { tone, title, description } = toast.content;
        const ToneIcon = TONE_ICONS[tone];
        return (
          <AriaToast
            toast={toast}
            data-tone={tone}
            className="flex items-start gap-3 rounded border border-border bg-canvas p-3 text-fg shadow-md transition-[opacity,translate] duration-normal starting:translate-y-2 starting:opacity-0"
          >
            <ToneIcon className={cx("mt-2 size-4", TOAST_TONE_CLASSES[tone])} />
            <AriaToastContent className="grid min-w-0 flex-1 gap-1 py-1 wrap-anywhere">
              <Text slot="title" className="font-medium">
                {title}
              </Text>
              {description ? (
                <Text slot="description" className="text-sm text-fg-muted">
                  {description}
                </Text>
              ) : null}
            </AriaToastContent>
            <IconButton
              slot="close"
              size="sm"
              aria-label={closeLabel}
              icon={<CloseIcon />}
            />
          </AriaToast>
        );
      }}
    </AriaToastRegion>
  );
}
