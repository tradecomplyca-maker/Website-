import type { ReactNode } from "react";

import { cx } from "@/lib/class-names";

// What a list or page shows when it has nothing yet (docs/UI.md): say what
// is missing and offer one next action. A small icon at most, never a
// cartoon illustration; the text is start-aligned like the rest of the page.

export interface EmptyStateProps {
  /** What is missing, such as "No listings yet". */
  readonly title: string;
  /** The heading level that fits the page outline. Default 2. */
  readonly headingLevel?: 2 | 3 | 4;
  /** One or two sentences on why, or what happens next. */
  readonly description?: ReactNode;
  /** A decorative icon, such as one from ./icons. */
  readonly icon?: ReactNode;
  /** The one next action, such as a Button or a standalone Link. */
  readonly action?: ReactNode;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function EmptyState({
  title,
  headingLevel = 2,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div
      className={cx(
        "flex min-w-0 max-w-prose flex-col items-start gap-2 py-8 wrap-anywhere",
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="mb-2 inline-flex size-10 items-center justify-center rounded bg-surface text-fg-muted [&_svg]:size-5"
        >
          {icon}
        </span>
      ) : null}
      <Heading className="text-lg font-semibold">{title}</Heading>
      {description ? <div className="text-fg-muted">{description}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
