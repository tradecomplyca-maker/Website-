"use client";

import { useEffect, useState } from "react";
import { Button as AriaButton } from "react-aria-components/Button";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { buttonClassName } from "./button-styles";
import { CopyIcon } from "./icons";

// Copies a text, such as a CodeBlock's code, to the clipboard (docs/UI.md;
// D-030). The button keeps one name; what happened is shown beside it and
// announced in a polite live region, which is on the page from the start so
// screen readers notice the change. If the browser refuses (no clipboard
// access, or a page served without HTTPS), the text to copy is selected
// instead and the message says so, so the reader can copy it with the
// keyboard.

/** How long "Copied" stays before the message clears, in milliseconds. */
export const COPIED_MESSAGE_MS = 4000;

export interface CopyButtonLabels {
  /** The button's label, such as "Copy". */
  readonly copy: string;
  /** Shown and announced after copying, such as "Copied". */
  readonly copied: string;
  /** Shown and announced when the browser refuses, such as "Couldn't copy. The code is selected; copy it with your keyboard." */
  readonly failed: string;
}

export interface CopyButtonProps {
  /** What to copy. */
  readonly text: string;
  readonly labels: CopyButtonLabels;
  /** The element holding the text, selected if copying fails. */
  readonly sourceId?: string;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

type CopyStatus = "idle" | "copied" | "failed";

/** Selects the contents of an element, so the reader can copy them. */
function selectContents(id: string | undefined) {
  const source = id ? document.getElementById(id) : null;
  const selection = window.getSelection();
  if (source === null || selection === null) return;
  selection.selectAllChildren(source);
}

export function CopyButton({
  text,
  labels,
  sourceId,
  className,
}: CopyButtonProps) {
  const copyLabel = requireText(labels.copy, "The CopyButton copy label");
  const copiedLabel = requireText(labels.copied, "The CopyButton copied label");
  const failedLabel = requireText(labels.failed, "The CopyButton failed label");
  const [status, setStatus] = useState<CopyStatus>("idle");

  // "Copied" clears after a while; a failure stays until the next press,
  // because it tells the reader what to do.
  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), COPIED_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    // Clear first, so copying twice is announced twice.
    setStatus("idle");
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      selectContents(sourceId);
      setStatus("failed");
    }
  };

  const message =
    status === "copied" ? copiedLabel : status === "failed" ? failedLabel : "";

  return (
    <div
      className={cx(
        "flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1",
        className,
      )}
    >
      <span
        role="status"
        className={cx(
          "min-w-0 text-sm wrap-anywhere",
          status === "failed" ? "text-danger-fg" : "text-fg-muted",
        )}
      >
        {message}
      </span>
      <AriaButton
        onPress={() => void copy()}
        className={buttonClassName({ variant: "secondary", size: "sm" })}
      >
        <CopyIcon />
        <span className="min-w-0 wrap-anywhere">{copyLabel}</span>
      </AriaButton>
    </div>
  );
}
