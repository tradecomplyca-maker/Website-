// The theme choice (P0-14, D-024, D-032): the operating system's preference
// by default, or light or dark when the visitor picks one. The server reads
// the cookie and sets `data-theme` on <html>, so the page arrives in the
// right theme with no script and no flash. Pure, shared by the server
// action, the root layout and the tests.

import type { Theme } from "./design-tokens";

export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

/**
 * First-party, read only by the server. Set only when the visitor picks
 * light or dark, and deleted when they go back to the system's preference.
 */
export const THEME_COOKIE = "theme";

/** A year: a display preference the visitor set on purpose and can change at any time. */
export const THEME_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

function isThemeChoice(value: unknown): value is ThemeChoice {
  return (THEME_CHOICES as readonly unknown[]).includes(value);
}

/** The theme a cookie asks for; anything but `light` or `dark` means the system's. */
export function parseThemeCookie(value: string | undefined): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** The `data-theme` value for <html>, or undefined to follow the system. */
export function themeAttribute(value: string | undefined): Theme | undefined {
  return parseThemeCookie(value) ?? undefined;
}

/** The choice to show in the theme picker for a cookie. */
export function themeChoiceFor(value: string | undefined): ThemeChoice {
  return parseThemeCookie(value) ?? "system";
}

/** Reads the theme form's single `theme` field, or null if it isn't one of the choices. */
export function parseThemeForm(
  form: Pick<FormData, "getAll">,
): ThemeChoice | null {
  const values = form.getAll("theme");
  if (values.length !== 1) return null;
  const [value] = values;
  return isThemeChoice(value) ? value : null;
}
