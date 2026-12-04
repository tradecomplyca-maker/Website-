"use client";

import type { ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components/Button";
import {
  Disclosure,
  DisclosureGroup,
  DisclosurePanel,
  Heading,
} from "react-aria-components/DisclosureGroup";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { ChevronDownIcon } from "./icons";

// Sections that open and close under their headings, such as a listing's
// questions and answers (docs/UI.md; D-030). React Aria's DisclosureGroup:
// each heading holds a button that Enter and Space toggle, which tells
// screen readers whether its section is open (`aria-expanded`) and which
// section it controls. Tab moves from heading to heading and into an open
// section. A closed section's content stays in the page, hidden, so the
// browser's find-in-page can still open it where supported. The chevron
// turns when a section opens, so the state doesn't rest on the screen
// reader alone.

export interface AccordionItem {
  /** Unique in the accordion; `defaultExpandedKeys` uses it. */
  readonly id: string;
  /** The heading, such as "What does the security scan check?". */
  readonly title: string;
  readonly content: ReactNode;
  readonly isDisabled?: boolean;
}

export interface AccordionProps {
  readonly items: readonly AccordionItem[];
  /** The headings' level, to fit the page's outline. Default 3. */
  readonly headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Lets several sections be open at once. Default: opening one closes the other. */
  readonly allowsMultipleExpanded?: boolean;
  /** The sections open at first. */
  readonly defaultExpandedKeys?: readonly string[];
  /** Layout only, such as a margin. */
  readonly className?: string;
}

/** A section's button: the full width of the heading, at least 44 px tall. */
export const ACCORDION_TRIGGER_CLASSES =
  "flex min-h-11 w-full min-w-0 cursor-default items-center justify-between gap-3 rounded py-3 text-start text-base font-medium text-fg data-hovered:underline data-disabled:cursor-not-allowed data-disabled:opacity-50";

export function Accordion({
  items,
  headingLevel = 3,
  allowsMultipleExpanded = false,
  defaultExpandedKeys,
  className,
}: AccordionProps) {
  return (
    <DisclosureGroup
      allowsMultipleExpanded={allowsMultipleExpanded}
      defaultExpandedKeys={defaultExpandedKeys}
      className={cx(
        "min-w-0 divide-y divide-border border-y border-border",
        className,
      )}
    >
      {items.map((item) => (
        <Disclosure
          key={item.id}
          id={item.id}
          isDisabled={item.isDisabled}
          className="group min-w-0"
        >
          <Heading level={headingLevel} className="flex min-w-0">
            <AriaButton slot="trigger" className={ACCORDION_TRIGGER_CLASSES}>
              <span className="min-w-0 wrap-anywhere">
                {requireText(item.title, "An Accordion title")}
              </span>
              <ChevronDownIcon className="size-5 shrink-0 text-fg-muted transition-transform group-data-expanded:rotate-180" />
            </AriaButton>
          </Heading>
          {/* The padding is inside: a closed panel keeps its box while
              hidden until found, and must take no room. */}
          <DisclosurePanel className="min-w-0 text-fg wrap-anywhere">
            <div className="pb-4">{item.content}</div>
          </DisclosurePanel>
        </Disclosure>
      ))}
    </DisclosureGroup>
  );
}
