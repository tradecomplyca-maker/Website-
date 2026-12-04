import type { ReactNode } from "react";

import { cx } from "@/lib/class-names";

// A plain container (docs/UI.md): a raised surface with a 1 px edge and the
// one corner radius. It sets no layout of its own beyond padding, and
// `min-w-0` so text inside a grid or flex row can wrap instead of pushing
// the row wider than the screen.

export const CARD_ELEMENTS = ["div", "section", "article", "li"] as const;
export type CardElement = (typeof CARD_ELEMENTS)[number];

export interface CardProps {
  readonly children: ReactNode;
  /** The element to render: `article` for a self-contained item such as a listing, `li` in a list. Default `div`. */
  readonly as?: CardElement;
  /** Names a `section` or `article` card by the id of its heading. */
  readonly "aria-labelledby"?: string;
  /** Layout only, such as grid placement or a margin; never colors or padding. */
  readonly className?: string;
}

export const CARD_CLASSES =
  "min-w-0 rounded border border-border bg-surface p-4 text-fg";

export function Card({
  children,
  as: Element = "div",
  "aria-labelledby": labelledBy,
  className,
}: CardProps) {
  return (
    <Element
      aria-labelledby={labelledBy}
      className={cx(CARD_CLASSES, className)}
    >
      {children}
    </Element>
  );
}
