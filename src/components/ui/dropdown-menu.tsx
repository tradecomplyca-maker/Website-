"use client";

import type { ReactElement, ReactNode } from "react";
import {
  Menu,
  MenuItem,
  MenuTrigger,
  Popover as AriaPopover,
} from "react-aria-components/Menu";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import {
  FLOATING_LAYER_STYLE,
  useModalPopoverContainer,
} from "./overlay-layer";
import { FLOATING_PANEL_CLASSES } from "./popover";

// A DropdownMenu (docs/UI.md, D-029): a list of actions behind a button,
// such as a listing's Edit, Duplicate and Delete. React Aria opens it with
// Enter, Space or the arrow keys and moves focus to the first (or, with the
// up arrow, last) item; the arrow keys, Home and End move between items and
// typing jumps to an item by its first letters; Enter or Space runs the
// focused item and closes the menu; Escape or a click outside closes it,
// and focus returns to the button. Like Popover, it hangs off its button
// and scrolls with the page, and the click-catching element behind it sits
// in a container that declares `data-layout="dialog"` (./overlay-layer.ts).

export const MENU_ITEM_TONES = ["default", "danger"] as const;
export type MenuItemTone = (typeof MENU_ITEM_TONES)[number];

/**
 * Text color per tone, on the menu's canvas or the surface of a hovered or
 * focused item; both pairs are contrast-checked (src/lib/design-tokens.ts).
 * A danger item also says what it does in words, such as "Delete listing".
 */
export const MENU_ITEM_TONE_CLASSES: Record<MenuItemTone, string> = {
  default: "text-fg",
  danger: "text-danger-fg",
};

export const MENU_PLACEMENTS = [
  "bottom start",
  "bottom end",
  "top start",
  "top end",
] as const;
export type MenuPlacement = (typeof MENU_PLACEMENTS)[number];

export interface DropdownMenuProps {
  /**
   * The button that opens it, such as a Button with ChevronDownIcon at the
   * end. Its name also names the menu for screen readers (React Aria links
   * them), so an IconButton needs an `aria-label` that fits both, such as
   * "Listing actions".
   */
  readonly trigger: ReactElement;
  /** The DropdownMenuItems. */
  readonly children: ReactNode;
  /** Runs with the chosen item's `id`. */
  readonly onAction?: (id: string) => void;
  /** Default `bottom start`: below the button, lined up with its start edge. */
  readonly placement?: MenuPlacement;
}

export function DropdownMenu({
  trigger,
  children,
  onAction,
  placement = "bottom start",
}: DropdownMenuProps) {
  const container = useModalPopoverContainer();
  return (
    <MenuTrigger>
      {trigger}
      <AriaPopover
        UNSTABLE_portalContainer={container}
        placement={placement}
        offset={4}
        style={FLOATING_LAYER_STYLE}
        // At least as wide as the button, at most 384 px and never wider
        // than the screen less React Aria's 12 px margin on each side.
        className={cx(
          "w-max min-w-(--trigger-width) max-w-[min(var(--container-sheet),calc(100%-var(--spacing)*6))]",
          FLOATING_PANEL_CLASSES,
        )}
      >
        <Menu
          onAction={onAction ? (key) => onAction(String(key)) : undefined}
          className="grid p-1 outline-none"
        >
          {children}
        </Menu>
      </AriaPopover>
    </MenuTrigger>
  );
}

export interface DropdownMenuItemProps {
  /** Passed to the menu's `onAction` when chosen. */
  readonly id: string;
  /** The visible label. */
  readonly children: string;
  /** Default `default`; `danger` for an action that destroys something. */
  readonly tone?: MenuItemTone;
  readonly isDisabled?: boolean;
}

export function DropdownMenuItem({
  id,
  children,
  tone = "default",
  isDisabled,
}: DropdownMenuItemProps) {
  return (
    <MenuItem
      id={id}
      textValue={requireText(children, "A DropdownMenuItem label")}
      isDisabled={isDisabled}
      // The focus ring is drawn inside the item, so the menu's scrolling
      // edge never cuts it off. 40 px tall, 44 px on touch screens.
      className={cx(
        "flex min-h-10 cursor-default items-center rounded px-3 py-2 text-sm wrap-anywhere -outline-offset-2 select-none pointer-coarse:min-h-11 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-focused:bg-surface",
        MENU_ITEM_TONE_CLASSES[tone],
      )}
    >
      {children}
    </MenuItem>
  );
}
