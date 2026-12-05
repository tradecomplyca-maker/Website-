"use client";

import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { CheckIcon, DangerIcon } from "@/components/ui/icons";
import type { ClientText } from "@/i18n/client-messages";
import { THEME_CHOICES, type ThemeChoice } from "@/lib/theme";

// The theme picker in the footer (P0-14, D-024, D-032): the system's
// preference, light or dark, as three toggle buttons in a named group. The
// chosen one is pressed (`aria-pressed`) and shows a check mark, so the
// choice never relies on color. The choice is saved by a server action in a
// cookie the root layout reads, and Next.js re-renders the page after the
// action, so <html> gets its new `data-theme` from the server, the same way
// every later page does: no script sets the theme. Buttons rather than a
// Select keep the code every page loads small (D-032).

export type SaveThemeAction = (form: FormData) => Promise<{ ok: boolean }>;

export function ThemePicker({
  text,
  initial,
  action,
}: {
  /** The `ThemePicker` messages, translated on the server. */
  readonly text: ClientText<"ThemePicker">;
  readonly initial: ThemeChoice;
  /** `saveTheme` from src/server/theme/actions.ts, passed in by the footer. */
  readonly action: SaveThemeAction;
}) {
  const labelId = useId();
  const errorId = useId();
  const [value, setValue] = useState<ThemeChoice>(initial);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const choose = (choice: ThemeChoice) => {
    if (choice === value) return;
    setValue(choice);
    setFailed(false);
    const form = new FormData();
    form.set("theme", choice);
    startTransition(async () => {
      try {
        if (!(await action(form)).ok) setFailed(true);
      } catch {
        // Offline, or the server failed: the choice isn't saved.
        setFailed(true);
      }
    });
  };

  return (
    <div className="grid min-w-0 gap-2">
      <span id={labelId} className="text-sm font-medium">
        {text.label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={failed ? errorId : undefined}
        className="flex flex-wrap gap-2"
      >
        {THEME_CHOICES.map((choice) => (
          <Button
            key={choice}
            variant="secondary"
            size="sm"
            aria-pressed={choice === value}
            icon={choice === value ? <CheckIcon /> : undefined}
            onPress={() => choose(choice)}
          >
            {text[choice]}
          </Button>
        ))}
      </div>
      {failed ? (
        <p
          id={errorId}
          className="flex items-start gap-2 text-sm text-danger-fg"
        >
          <DangerIcon className="mt-1 size-4" />
          <span className="min-w-0">{text.error}</span>
        </p>
      ) : null}
    </div>
  );
}
