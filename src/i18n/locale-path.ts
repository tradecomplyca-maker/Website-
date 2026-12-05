import type { AppLocale } from "./locales";
import { routing } from "./routing";

// An internal address in a locale (D-031, D-032): `/sell` in English,
// `/en-XA/sell` in the pseudo-locale, as `getPathname()` from
// ./navigation.ts writes it under the `as-needed` prefix routing. For
// Server Components on every page (the header, the footer, the 404 page):
// a Server Component that imports ./navigation.ts puts next-intl's client
// Link, with its message formatter, into every page's scripts, about 10 KB.
// A unit test keeps the two in step for every routed locale.

/** `href` is an absolute internal path, such as `/` or `/sell?ref=home`. */
export function localePath(href: `/${string}`, locale: AppLocale): string {
  if (locale === routing.defaultLocale) return href;
  return href === "/" ? `/${locale}` : `/${locale}${href}`;
}
