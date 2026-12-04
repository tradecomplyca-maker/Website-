"use client";

import NextLink from "next/link";
import { Link as AriaLink } from "react-aria-components/Link";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { ChevronEndIcon } from "./icons";

// Breadcrumbs (docs/UI.md): where the page sits, such as Home > Department >
// Listing, as a `nav` landmark holding an ordered list. The crumbs above the
// page are React Aria links that navigate with Next.js; the last crumb is
// the current page, plain text marked `aria-current="page"`, so it isn't a
// link to the page the reader is on. Long names wrap rather than truncate,
// so the whole trail stays readable on a phone.
//
// React Aria's own Breadcrumbs component isn't used: it labels the list with
// its built-in English "Breadcrumbs" unless given a label, repeating the
// landmark's name, and it keeps the current page as a disabled link.

export interface BreadcrumbItem {
  /** The page's name, as in its heading. */
  readonly label: string;
  /** Where the crumb leads. The last crumb is the current page and has none. */
  readonly href?: string;
}

export interface BreadcrumbsProps {
  /** Names the navigation landmark, such as "Breadcrumb". */
  readonly label: string;
  /** From the top of the site down to the current page, which is last. */
  readonly items: readonly BreadcrumbItem[];
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function Breadcrumbs({ label, items, className }: BreadcrumbsProps) {
  const last = items.length - 1;
  return (
    <nav
      aria-label={requireText(label, "The Breadcrumbs label")}
      className={cx("min-w-0", className)}
    >
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {items.map((item, index) => {
          const text = requireText(item.label, "A breadcrumb label");
          const isCurrent = index === last;
          return (
            <li key={index} className="flex min-w-0 items-center gap-1">
              {isCurrent || item.href === undefined ? (
                <span
                  aria-current={isCurrent ? "page" : undefined}
                  className={cx(
                    "inline-flex min-h-6 min-w-0 items-center wrap-anywhere",
                    isCurrent ? "font-medium text-fg" : "text-fg-muted",
                  )}
                >
                  {text}
                </span>
              ) : (
                <AriaLink
                  href={item.href}
                  className="inline-flex min-h-6 min-w-0 items-center text-fg-muted no-underline wrap-anywhere data-focus-visible:underline data-hovered:underline"
                  render={(domProps) =>
                    "href" in domProps ? (
                      <NextLink {...domProps} />
                    ) : (
                      <span {...domProps} />
                    )
                  }
                >
                  {text}
                </AriaLink>
              )}
              {isCurrent ? null : (
                <ChevronEndIcon className="size-4 text-fg-muted" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
