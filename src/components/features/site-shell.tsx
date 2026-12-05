import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

import { AriaI18nProvider } from "@/i18n/aria-i18n-provider";
import { clientMessages } from "@/i18n/client-messages";
import type { AppLocale } from "@/i18n/locales";
import { localePath } from "@/i18n/locale-path";
import { readConsent } from "@/server/consent";
import { saveConsent } from "@/server/consent/actions";

import { ConsentProvider } from "./consent-provider";
import { CookieBanner } from "./cookie-banner";
import { ErrorPageTextProvider } from "./error-page-text";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { MAIN_CONTENT_ID, SkipLink } from "./skip-link";

// Every page's frame (P0-14, D-032): the skip link, the cookie banner on a
// first visit, the header, the page in <main>, and the footer. Used by the
// locale layout, and by the root 404 page, so a missing page looks like
// every other page. Client components get their translated strings as
// props from here (src/i18n/client-messages.ts), so the browser needs no
// message formatter.

export async function SiteShell({
  locale,
  children,
}: {
  readonly locale: AppLocale;
  readonly children: ReactNode;
}) {
  const [messages, consent] = await Promise.all([getMessages(), readConsent()]);
  const text = clientMessages(messages);
  const homeHref = localePath("/", locale);
  return (
    <AriaI18nProvider locale={locale}>
      <ConsentProvider
        text={text.Consent}
        initial={consent}
        action={saveConsent}
      >
        <ErrorPageTextProvider value={{ text: text.ErrorPage, homeHref }}>
          <div className="flex min-h-dvh flex-col">
            <SkipLink />
            <CookieBanner />
            <SiteHeader />
            {/* Focusable from the skip link only; the page's own heading
                and controls show focus. */}
            <main
              id={MAIN_CONTENT_ID}
              tabIndex={-1}
              className="flex-1 outline-none"
            >
              {children}
            </main>
            <SiteFooter />
          </div>
        </ErrorPageTextProvider>
      </ConsentProvider>
    </AriaI18nProvider>
  );
}
