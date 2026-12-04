import { useId } from "react";

import { cx } from "@/lib/class-names";

import { CopyButton, type CopyButtonLabels } from "./copy-button";
import { Scroller } from "./scroller";

// Code, a command or a key shown exactly as written (docs/UI.md; D-030),
// such as an install command or an API response. Lines never wrap, because
// a wrapped command is easy to copy wrongly; a long line scrolls sideways
// inside a named, focusable Scroller instead of widening the page. The code
// is plain text in `<pre><code>`: React escapes it, so seller-supplied code
// can't inject markup. Syntax highlighting waits for a highlighter (a new
// dependency, D-030). A Server Component; only the optional copy button
// runs in the browser.

export interface CodeBlockProps {
  /** The code, exactly as it should be copied. Line breaks are kept. */
  readonly code: string;
  /** Names the scrolling region for screen readers, such as "Install command". */
  readonly label: string;
  /** Shows a copy button with these texts. */
  readonly copyLabels?: CopyButtonLabels;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

export function CodeBlock({
  code,
  label,
  copyLabels,
  className,
}: CodeBlockProps) {
  const codeId = useId();
  return (
    <div
      className={cx(
        "grid min-w-0 rounded border border-border bg-surface text-fg",
        className,
      )}
    >
      {copyLabels ? (
        <CopyButton
          text={code}
          labels={copyLabels}
          sourceId={codeId}
          className="border-b border-border p-2"
        />
      ) : null}
      {/* `w-max` lets the code be as wide as its longest line, so the
          scroller, not the page, holds it; `min-w-full` keeps a short
          block's background across the whole frame. */}
      <Scroller label={label} className="rounded">
        <pre className="w-max min-w-full p-4 font-mono text-sm">
          <code id={codeId}>{code}</code>
        </pre>
      </Scroller>
    </div>
  );
}
