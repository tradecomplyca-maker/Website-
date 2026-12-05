"use server";

import { cookies } from "next/headers";

import {
  CONSENT_COOKIE,
  parseConsentForm,
  serializeConsent,
  type ConsentActionState,
} from "@/lib/consent";

import { CONSENT_COOKIE_OPTIONS, readConsent } from "./index";

// The server action behind the cookie banner and the cookie settings dialog
// (P0-14, D-032). Server actions are public endpoints (CLAUDE.md): it reads
// only the fields it knows, refuses anything else, and needs no sign-in,
// because every visitor may make this choice. Next.js refuses calls from
// other origins. Per-IP rate limits arrive for every server action with
// P1-12; this one does no work beyond setting a cookie on its caller.

/**
 * Saves the visitor's choice in the consent cookie and returns the choices
 * now in effect. The first argument is the previous state from React's
 * `useActionState`, sent by the browser, so it is ignored.
 */
export async function saveConsent(
  _previous: unknown,
  form: FormData,
): Promise<ConsentActionState> {
  if (!(form instanceof FormData)) {
    return { consent: await readConsent(), error: true };
  }
  const choices = parseConsentForm(form);
  if (choices === null) {
    return { consent: await readConsent(), error: true };
  }
  (await cookies()).set(
    CONSENT_COOKIE,
    serializeConsent(choices, new Date()),
    CONSENT_COOKIE_OPTIONS,
  );
  return { consent: { choices, source: "saved" }, error: false };
}
