"use client";

import { Button } from "@/components/ui/button";
import { DangerIcon } from "@/components/ui/icons";
import { CONSENT_DENIED, CONSENT_GRANTED } from "@/lib/consent";

import { useConsent } from "./consent-provider";

// The cookie banner (P0-14, D-032): asked on the first visit, before any
// optional cookie is set, and not again once the visitor chooses or their
// browser sends a Global Privacy Control signal. Accept all, Reject all and
// Customize look the same, so no answer is pushed. It sits in the page's
// flow at the top, as a named region rather than a fixed bar or a modal: it
// covers nothing at any width or zoom, traps no focus, and the page works
// while it waits. Accept and Reject are a plain form posting to the server
// action, so they work before the page's scripts load. Pressing one twice
// saves the same choice twice, which is harmless.

export function CookieBanner() {
  const { text, consent, error, formAction, openSettings } = useConsent();
  if (consent.source !== "default") return null;

  return (
    <section
      aria-label={text.bannerLabel}
      className="border-b border-border bg-surface"
    >
      <form
        action={formAction}
        className="mx-auto grid max-w-content gap-4 px-4 py-4 md:flex md:items-center"
      >
        <div className="grid min-w-0 gap-2 md:flex-1">
          <p className="max-w-prose">{text.bannerText}</p>
          {error ? (
            <p className="flex items-start gap-2 text-danger-fg">
              <DangerIcon className="mt-1 size-4" />
              <span className="min-w-0">{text.error}</span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3 md:shrink-0">
          <Button
            type="submit"
            variant="secondary"
            name="analytics"
            value={CONSENT_GRANTED}
          >
            {text.acceptAll}
          </Button>
          <Button
            type="submit"
            variant="secondary"
            name="analytics"
            value={CONSENT_DENIED}
          >
            {text.rejectAll}
          </Button>
          <Button variant="secondary" onPress={openSettings}>
            {text.customize}
          </Button>
        </div>
      </form>
    </section>
  );
}
