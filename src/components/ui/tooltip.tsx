"use client";

import type { ReactElement } from "react";
import {
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from "react-aria-components/Tooltip";

import { requireText } from "@/lib/required-text";

import { FLOATING_LAYER_STYLE, useFloatingContainer } from "./overlay-layer";

// A Tooltip (docs/UI.md, D-029): a short hint beside a button, such as the
// full name behind an icon. React Aria shows it when the button gets
// keyboard focus, at once, or when a mouse rests on it, after a delay; it
// stays while the pointer moves onto it, hides on Escape, and describes
// the button for screen readers (`aria-describedby`). It never shows for
// touch, so it holds nothing a phone user needs: the button keeps its own
// name (an IconButton's `aria-label`), and the tooltip only repeats or adds
// to it. Inside a Dialog or Sheet it renders in the panel.

/** Above or below the button only, for the reason Popover gives (./popover.tsx). */
export const TOOLTIP_PLACEMENTS = ["top", "bottom"] as const;
export type TooltipPlacement = (typeof TOOLTIP_PLACEMENTS)[number];

/** A mouse must rest this long, in milliseconds, before the tooltip shows. */
export const TOOLTIP_DELAY_MS = 700;

export interface TooltipProps {
  /** The button it describes: a Button, IconButton or Link from this folder. */
  readonly children: ReactElement;
  /** The hint, in a few words. */
  readonly text: string;
  /** Default `top`; it flips when there is no room. */
  readonly placement?: TooltipPlacement;
}

export function Tooltip({ children, text, placement = "top" }: TooltipProps) {
  const hint = requireText(text, "The Tooltip text");
  const container = useFloatingContainer();
  return (
    <TooltipTrigger delay={TOOLTIP_DELAY_MS}>
      {children}
      <AriaTooltip
        UNSTABLE_portalContainer={container}
        placement={placement}
        offset={6}
        style={FLOATING_LAYER_STYLE}
        // At most 320 px, and never wider than the screen less React Aria's
        // 12 px margin on each side.
        className="max-w-[min(var(--container-tooltip),calc(100%-var(--spacing)*6))] rounded border border-border-strong bg-surface px-2 py-1 text-sm text-fg shadow-sm wrap-anywhere transition-opacity duration-fast data-entering:opacity-0 data-exiting:opacity-0"
      >
        {hint}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
