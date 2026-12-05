import { cookies, headers } from "next/headers";

import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_SECONDS,
  effectiveConsent,
  isGlobalPrivacyControlOn,
  parseConsentCookie,
  type ConsentCategory,
  type ConsentState,
} from "@/lib/consent";

// Reads the visitor's cookie consent for this request (P0-14, D-032). The
// one place server code asks whether an optional category is allowed:
// analytics (P10-07) calls `hasConsent("analytics")` before it sets or
// sends anything that identifies a device or session.

/** The choices in effect: a saved choice, a Global Privacy Control refusal, or the default (all optional off). */
export async function readConsent(): Promise<ConsentState> {
  const [cookieStore, requestHeaders] = await Promise.all([
    cookies(),
    headers(),
  ]);
  return effectiveConsent(
    parseConsentCookie(cookieStore.get(CONSENT_COOKIE)?.value, new Date()),
    isGlobalPrivacyControlOn(requestHeaders.get("sec-gpc")),
  );
}

/** Whether the visitor allowed an optional category. False until they do. */
export async function hasConsent(category: ConsentCategory): Promise<boolean> {
  return (await readConsent()).choices[category];
}

/**
 * The consent cookie's attributes: first-party, sent only over HTTPS (and
 * to localhost in development and tests), never to scripts, and not on
 * requests from other sites that change something.
 */
export const CONSENT_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: CONSENT_MAX_AGE_SECONDS,
} as const;
