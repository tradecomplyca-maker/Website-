import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

import {
  isLocaleRoutedPath,
  LOCALE_REQUEST_HEADER,
  routing,
} from "@/i18n/routing";
import {
  buildContentSecurityPolicy,
  createNonce,
} from "@/server/security/headers";

const handleLocaleRouting = createMiddleware(routing);

/**
 * Gives every request its own Content Security Policy nonce (D-023) and
 * maps page addresses to their locale (D-031). The other security headers
 * are the same on every response and come from `next.config.ts`.
 *
 * The proxy is never an authorization check on its own: pages, server
 * actions and route handlers check permissions themselves (CLAUDE.md).
 */
export function proxy(request: NextRequest): NextResponse {
  const contentSecurityPolicy = buildContentSecurityPolicy({
    nonce: createNonce(),
    isDevelopment: process.env.NODE_ENV === "development",
  });

  // Next.js reads the nonce from the request's policy while rendering and
  // adds it to its own scripts and stylesheets. Pages render per request
  // (the root layout calls connection()), so each response gets this nonce.
  // A locale header the client sent is dropped, so it can't choose the
  // language of a page outside the locale routes.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);
  requestHeaders.delete(LOCALE_REQUEST_HEADER);

  // next-intl builds its rewrite or pass-through from the headers of the
  // request it is given, so the policy reaches the renderer through it too.
  // It reads only the address and the headers, so the request is rebuilt
  // from those and the original body is left alone.
  const response = isLocaleRoutedPath(request.nextUrl.pathname)
    ? handleLocaleRouting(
        new NextRequest(request.url, { headers: requestHeaders }),
      )
    : NextResponse.next({ request: { headers: requestHeaders } });

  // On every response, the locale redirects included.
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = {
  // Everything except build files under /_next/static/ and the image
  // optimizer endpoint itself, which never answer with an HTML document. Any
  // other path can render the HTML 404 page with Next's scripts, so it gets
  // the policy: `$` keeps /_next/imagefoo in, and /favicon.ico is not skipped
  // because, with no icon in the app, it is that 404 page. Locale routing
  // covers fewer paths (isLocaleRoutedPath) and is decided inside the proxy,
  // so the paths it skips still get the policy. The matcher must be a
  // literal: Next.js reads it at build time.
  matcher: ["/((?!_next/static/|_next/image$).*)"],
};
