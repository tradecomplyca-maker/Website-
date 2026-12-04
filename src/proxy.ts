import { NextResponse, type NextRequest } from "next/server";

import {
  buildContentSecurityPolicy,
  createNonce,
} from "@/server/security/headers";

/**
 * Gives every request its own Content Security Policy nonce (D-023). The
 * other security headers are the same on every response and come from
 * `next.config.ts`.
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
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = {
  // Everything except build files under /_next/static/ and the image
  // optimizer endpoint itself, which never answer with an HTML document. Any
  // other path can render the HTML 404 page with Next's scripts, so it gets
  // the policy: `$` keeps /_next/imagefoo in, and /favicon.ico is not skipped
  // because, with no icon in the app, it is that 404 page. The matcher must
  // be a literal: Next.js reads it at build time.
  matcher: ["/((?!_next/static/|_next/image$).*)"],
};
