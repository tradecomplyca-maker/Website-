import { defineRouting } from "next-intl/routing";

import { DEFAULT_LOCALE, routedLocales } from "./locales";

// Locale routing (P0-13, D-031), read by src/proxy.ts, the request config
// and the navigation helpers.

/**
 * The routing for a build that does or doesn't serve the pseudo-locale.
 *
 * - English needs no prefix (`/sell`); other locales have one (`/en-XA/sell`),
 *   and `/en/sell` redirects to `/sell`, so every page has one address.
 * - The locale comes from the address only: no `Accept-Language` guessing
 *   and no locale cookie, so a pseudo-locale visit never sticks and nothing
 *   is stored before the cookie banner asks (P0-14).
 * - No `Link` header of alternates: next-intl would list every routed
 *   locale in it, the pseudo-locale included. `hreflang` links come from
 *   `PUBLIC_LOCALES` when a second language ships.
 */
export function buildRouting(pseudoLocale: boolean) {
  return defineRouting({
    locales: routedLocales(pseudoLocale),
    defaultLocale: DEFAULT_LOCALE,
    localePrefix: "as-needed",
    localeDetection: false,
    localeCookie: false,
    alternateLinks: false,
  });
}

/**
 * This build's routing. next.config.ts writes I18N_PSEUDO_LOCALE into the
 * code at build time from `servesPseudoLocale()`, so the proxy and the
 * pages agree, and a value set at runtime can't add the pseudo-locale to a
 * production build. Anywhere the value isn't written in, it is off.
 */
export const routing = buildRouting(process.env.I18N_PSEUDO_LOCALE === "1");

// next-intl passes the locale it resolved to the renderer in this request
// header, and src/i18n/request.ts reads it back. Only src/proxy.ts may set it.
export const LOCALE_REQUEST_HEADER = "x-next-intl-locale";

/**
 * Paths that never get a locale (P0-13, D-031): route handlers under /api,
 * RFC 8615 files under /.well-known, the dev-only pages under /dev, Next.js's
 * own /_next paths, and files such as a future /robots.txt or /sitemap.xml
 * (a last segment with a dot; page slugs never have one). Everything else
 * is a page under src/app/[locale].
 */
export function isLocaleRoutedPath(pathname: string): boolean {
  return !/^\/(?:api|\.well-known|dev|_next)(?:\/|$)|\/[^/]*\.[^/]*$/.test(
    pathname,
  );
}
