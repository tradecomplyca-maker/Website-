"use client";

import NextLink from "next/link";
import type { ReactNode } from "react";
import {
  Link as AriaLink,
  type LinkProps as AriaLinkProps,
} from "react-aria-components/Link";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { ExternalLinkIcon } from "./icons";

// Links (docs/UI.md). React Aria's Link gives presses, hover (mouse only)
// and focus the same states as every other control. Links inside the site
// render Next.js's Link, so they navigate without a full page load and
// prefetch; links to other sites open in a new tab, show an icon, and tell
// screen readers so with a hint the caller passes in (a translated string).

export const LINK_VARIANTS = ["inline", "standalone"] as const;
export type LinkVariant = (typeof LINK_VARIANTS)[number];

/**
 * `inline` sits in running text: underlined in the link color by the base
 * style (src/styles/globals.css), so it never relies on color alone, and
 * long URLs wrap. `standalone` stands on its own line or in a list, where
 * its position marks it as a link, so it drops the underline until hovered
 * with a mouse or focused, and is at least 24 px tall.
 */
export const LINK_VARIANT_CLASSES: Record<LinkVariant, string> = {
  inline: "wrap-anywhere",
  standalone:
    "inline-flex min-h-6 max-w-full items-center gap-1 font-medium no-underline data-focus-visible:underline data-hovered:underline",
};

type ExternalProps =
  | {
      /** Another site: opens in a new tab and shows the external-link icon. */
      readonly external: true;
      /** Read after the link text, such as "(opens in a new tab)". */
      readonly newTabHint: string;
    }
  | { readonly external?: false; readonly newTabHint?: never };

export type LinkProps = Omit<
  AriaLinkProps,
  "children" | "className" | "style" | "render" | "href" | "target" | "rel"
> &
  ExternalProps & {
    readonly href: string;
    readonly children: ReactNode;
    /** Default `inline`. */
    readonly variant?: LinkVariant;
    /** Layout only, such as a margin; never colors or text styles. */
    readonly className?: string;
  };

export function Link({
  href,
  children,
  variant = "inline",
  external = false,
  newTabHint,
  className,
  ...props
}: LinkProps) {
  const classes = cx(LINK_VARIANT_CLASSES[variant], className);

  if (external) {
    return (
      <AriaLink
        {...props}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
      >
        {variant === "standalone" ? (
          <span className="min-w-0 wrap-anywhere">{children}</span>
        ) : (
          children
        )}
        <ExternalLinkIcon
          className={cx(
            "size-4",
            variant === "inline" && "ms-1 inline-block align-text-bottom",
          )}
        />
        <span className="sr-only">
          {` ${requireText(newTabHint ?? "", "The Link newTabHint")}`}
        </span>
      </AriaLink>
    );
  }

  return (
    <AriaLink
      {...props}
      href={href}
      className={classes}
      render={(domProps) =>
        "href" in domProps ? <NextLink {...domProps} /> : <span {...domProps} />
      }
    >
      {variant === "standalone" ? (
        <span className="min-w-0 wrap-anywhere">{children}</span>
      ) : (
        children
      )}
    </AriaLink>
  );
}
