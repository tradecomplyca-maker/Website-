"use server";

import { cookies } from "next/headers";

import {
  parseThemeForm,
  THEME_COOKIE,
  THEME_MAX_AGE_SECONDS,
} from "@/lib/theme";

// The server action behind the theme picker in the footer (P0-14, D-024,
// D-032). A public endpoint like every server action: it accepts one of
// the three choices and nothing else. Light or dark is saved in a
// first-party cookie the root layout reads to set `data-theme` on <html>;
// the system choice deletes it. The cookie stores a display setting the
// visitor asked for, so it needs no consent (D-032). Per-IP rate limits
// arrive for every server action with P1-12.

const THEME_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

/** Saves the theme and reports whether the form was accepted. */
export async function saveTheme(form: FormData): Promise<{ ok: boolean }> {
  if (!(form instanceof FormData)) return { ok: false };
  const choice = parseThemeForm(form);
  if (choice === null) return { ok: false };

  const cookieStore = await cookies();
  if (choice === "system") {
    // The same name and path as when it was set, or the browser keeps it.
    cookieStore.delete({ name: THEME_COOKIE, ...THEME_COOKIE_OPTIONS });
  } else {
    cookieStore.set(THEME_COOKIE, choice, {
      ...THEME_COOKIE_OPTIONS,
      maxAge: THEME_MAX_AGE_SECONDS,
    });
  }
  return { ok: true };
}
