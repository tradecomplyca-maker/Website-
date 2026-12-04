import type { ReactNode } from "react";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

// A box that scrolls sideways on purpose (docs/UI.md, "How the layout check
// works"; D-030), such as a wide Table or a long line in a CodeBlock: what
// is inside may be wider than the screen, the box itself never is, so the
// page never scrolls sideways. It declares `data-layout="scroller"`, which
// tells the layout check that content past the screen is meant to be there.
//
// The box is a named region in the tab order (WCAG 2.1.1): keyboard users
// focus it and scroll it with the arrow keys, and screen readers announce
// it by its name. It is focusable even when its content fits, so the tab
// order doesn't change with the width of the screen.

export interface ScrollerProps {
  /** Names the region for screen readers, such as "Recent orders". */
  readonly label: string;
  readonly children: ReactNode;
  /** Layout only, such as a margin or a corner radius that matches its frame. */
  readonly className?: string;
}

/**
 * Scrolls sideways and hides nothing downwards. `overflow-x: auto` makes
 * the browser treat the other axis as `auto` too; the box has no height of
 * its own, so it never scrolls downwards. Inline-size containment keeps
 * the content's width from counting as the box's own, so a grid or flex
 * column around it never grows to fit a wide table: the box takes the
 * width it is given, like a block. The focus ring is drawn inside the
 * edge, so a frame around the box can't cut it off.
 */
export const SCROLLER_CLASSES =
  "min-w-0 max-w-full overflow-x-auto overscroll-x-contain contain-inline-size focus-visible:-outline-offset-2";

export function Scroller({ label, children, className }: ScrollerProps) {
  return (
    <div
      role="region"
      aria-label={requireText(label, "The Scroller label")}
      tabIndex={0}
      data-layout="scroller"
      className={cx(SCROLLER_CLASSES, className)}
    >
      {children}
    </div>
  );
}
