// The locales the app knows, from one source (P0-13, D-031). Pure, with
// relative imports only, so next.config.ts can import it too.

import { PSEUDO_LOCALE } from "../lib/pseudo-locale";

/** English is the default, served without a prefix: `/` and `/sell`. */
export const DEFAULT_LOCALE = "en";

/**
 * The locales real users get. The language picker, the sitemap and
 * `hreflang` links read this list and nothing else, so the pseudo-locale
 * can never reach them. A new language is added here with its messages
 * file in `src/i18n/messages`.
 */
export const PUBLIC_LOCALES = [DEFAULT_LOCALE] as const;

export type PublicLocale = (typeof PUBLIC_LOCALES)[number];

/** Every locale a build may route: the public ones and the pseudo-locale. */
export type AppLocale = PublicLocale | typeof PSEUDO_LOCALE;

/**
 * The build's environment variables. Only `VERCEL_ENV` (set by Vercel to
 * `production`, `preview` or `development`) and `NODE_ENV` are read.
 */
export type LocaleBuildEnv = Readonly<Record<string, string | undefined>>;

/**
 * Whether a build serves the `en-XA` pseudo-locale (D-026): Vercel preview
 * and development builds, the local end-to-end build (which Playwright
 * builds with `VERCEL_ENV=preview`) and `next dev`. Never a production
 * deployment, and never a build that can't say what it is: a self-hosted
 * or local `next build` without `VERCEL_ENV` leaves it out, as does any
 * value Vercel doesn't set.
 */
export function servesPseudoLocale(env: LocaleBuildEnv): boolean {
  const vercelEnv = env.VERCEL_ENV?.trim();
  if (vercelEnv) {
    return vercelEnv === "preview" || vercelEnv === "development";
  }
  return env.NODE_ENV === "development";
}

/** The locales a build routes, the public ones first. */
export function routedLocales(pseudoLocale: boolean): readonly AppLocale[] {
  return pseudoLocale ? [...PUBLIC_LOCALES, PSEUDO_LOCALE] : PUBLIC_LOCALES;
}
