"use client";

import { useId, type ReactElement, type ReactNode } from "react";
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Heading,
} from "react-aria-components/Dialog";
import { Popover as AriaPopover } from "react-aria-components/Popover";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import {
  FLOATING_LAYER_STYLE,
  useModalPopoverContainer,
} from "./overlay-layer";

// A Popover (docs/UI.md, D-029): a small dialog next to the button that
// opened it, such as "What does this risk level mean?". React Aria places
// it beside the trigger and keeps it on screen, moves focus into it and
// keeps it there, hides the page from screen readers and locks its
// scrolling while it is open, closes it on Escape or a click outside, and
// returns focus to the trigger. It hangs off its button and scrolls with
// the page, so it is content placed on purpose, not a layer of its own;
// the fixed, click-catching element React Aria puts behind it sits in a
// container that declares `data-layout="dialog"` (./overlay-layer.ts).

/**
 * Above or below the button only: beside it, on a phone, a popover as wide
 * as the screen allows would reach past the edge, and React Aria keeps a
 * popover on screen only along the button's side.
 */
export const POPOVER_PLACEMENTS = ["top", "bottom"] as const;
export type PopoverPlacement = (typeof POPOVER_PLACEMENTS)[number];

/** Elevated: its own background, a border and a light shadow, never the shadow alone. */
export const FLOATING_PANEL_CLASSES =
  "overflow-auto rounded border border-border bg-canvas text-fg shadow-md transition-opacity duration-fast data-entering:opacity-0 data-exiting:opacity-0";

export interface PopoverProps {
  /** The button that opens it, such as a Button or IconButton. */
  readonly trigger: ReactElement;
  /** The visible heading, which also names it for screen readers. */
  readonly title: string;
  readonly children: ReactNode;
  /** Default `bottom`; it flips when there is no room. */
  readonly placement?: PopoverPlacement;
  /** Controlled open state; leave out to let the trigger open and close it. */
  readonly isOpen?: boolean;
  readonly onOpenChange?: (isOpen: boolean) => void;
}

export function Popover({
  trigger,
  title,
  children,
  placement = "bottom",
  isOpen,
  onOpenChange,
}: PopoverProps) {
  const heading = requireText(title, "The Popover title");
  const titleId = useId();
  const container = useModalPopoverContainer();

  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      {trigger}
      <AriaPopover
        UNSTABLE_portalContainer={container}
        placement={placement}
        offset={8}
        style={FLOATING_LAYER_STYLE}
        // At most 384 px, and never wider than the screen less React Aria's
        // 12 px margin on each side.
        className={cx(
          "w-max max-w-[min(var(--container-sheet),calc(100%-var(--spacing)*6))]",
          FLOATING_PANEL_CLASSES,
        )}
      >
        <AriaDialog
          aria-labelledby={titleId}
          className="grid gap-2 p-4 wrap-anywhere outline-none"
        >
          <Heading
            level={2}
            slot="title"
            id={titleId}
            className="text-base font-semibold"
          >
            {heading}
          </Heading>
          {children}
        </AriaDialog>
      </AriaPopover>
    </DialogTrigger>
  );
}
