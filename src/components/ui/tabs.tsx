"use client";

import type { ReactNode } from "react";
import {
  Tab,
  TabList,
  TabPanel,
  Tabs as AriaTabs,
  type Key,
} from "react-aria-components/Tabs";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

// Views of one thing side by side, one shown at a time, such as the
// library's All, Downloads and Subscriptions (docs/UI.md; D-030). React
// Aria's Tabs: the tab list is one stop in the tab order, the arrow keys
// move between tabs and show each one at once, Home and End go to the first
// and the last, and disabled tabs are skipped. Tab then moves into the
// panel (the panel itself when it holds nothing focusable).
//
// The tabs never wrap: when they don't fit, as on a phone, the list scrolls
// sideways inside a box declared `data-layout="scroller"`, and the browser
// scrolls the tab the keyboard moves to into view. The selected tab has an
// underline and a darker label, so its state doesn't rest on color alone.

export interface TabItem {
  /** Unique among the tabs; `selectedKey` and `onSelectionChange` use it. */
  readonly id: string;
  /** The tab's visible name, such as "Downloads". */
  readonly label: string;
  /** What the tab shows. Only the selected tab's content is rendered. */
  readonly content: ReactNode;
  readonly isDisabled?: boolean;
}

export interface TabsProps {
  /** Names the tab list for screen readers, such as "Library sections". */
  readonly label: string;
  readonly items: readonly TabItem[];
  /** The tab shown first when the component manages the selection. Default: the first enabled tab. */
  readonly defaultSelectedKey?: string;
  /** The tab shown, when the caller manages the selection. */
  readonly selectedKey?: string;
  readonly onSelectionChange?: (id: string) => void;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

/**
 * A tab: at least 40 px tall, 44 px on touch screens. The 2 px underline
 * of the selected tab matches the focus ring's width; the focus ring is
 * drawn inside the tab, so the scrolling list can't cut it off.
 */
export const TAB_CLASSES =
  "flex min-h-10 shrink-0 cursor-default items-center whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm font-medium text-fg-muted transition-colors pointer-coarse:min-h-11 data-hovered:text-fg data-selected:border-accent data-selected:text-fg data-disabled:cursor-not-allowed data-disabled:opacity-50 data-focus-visible:outline-2 data-focus-visible:outline-solid data-focus-visible:-outline-offset-2 data-focus-visible:outline-focus";

export function Tabs({
  label,
  items,
  defaultSelectedKey,
  selectedKey,
  onSelectionChange,
  className,
}: TabsProps) {
  return (
    <AriaTabs
      defaultSelectedKey={defaultSelectedKey}
      selectedKey={selectedKey}
      onSelectionChange={
        onSelectionChange
          ? (key: Key) => onSelectionChange(String(key))
          : undefined
      }
      disabledKeys={items.filter((item) => item.isDisabled).map(({ id }) => id)}
      className={cx("grid min-w-0 gap-4", className)}
    >
      <div
        data-layout="scroller"
        className="min-w-0 overflow-x-auto overscroll-x-contain border-b border-border contain-inline-size"
      >
        <TabList
          aria-label={requireText(label, "The Tabs label")}
          className="flex w-max min-w-full gap-1"
        >
          {items.map((item) => (
            <Tab key={item.id} id={item.id} className={TAB_CLASSES}>
              {requireText(item.label, "A tab label")}
            </Tab>
          ))}
        </TabList>
      </div>
      {items.map((item) => (
        <TabPanel
          key={item.id}
          id={item.id}
          className="min-w-0 rounded wrap-anywhere"
        >
          {item.content}
        </TabPanel>
      ))}
    </AriaTabs>
  );
}
