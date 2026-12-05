import { hasLocale, NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";

import { AriaI18nProvider } from "@/i18n/aria-i18n-provider";
import { routing } from "@/i18n/routing";

// Every page lives under this segment (P0-13, D-031). src/proxy.ts maps the
// address to it: `/sell` is /en/sell inside, `/en-XA/sell` is itself. The
// root layout (src/app/layout.tsx) renders <html> with this locale's `lang`
// and `dir`, because /dev/ui and the 404 page for addresses outside the
// locale routes need it too.

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  // The proxy gives every page address a locale this build serves. Only an
  // address outside the locale routes that Next.js still matches here, such
  // as /api, /dev or /favicon.ico, arrives with another value: a 404. Next.js
  // 16.5 sends that 404 as an error shell that the browser fills in (D-031).
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Server Components translate on the server. The browser gets the
  // locale, time zone and formats, and only the messages client components
  // use: none yet, so pages don't carry their text twice. A client
  // component that calls useTranslations() adds its namespace here.
  return (
    <NextIntlClientProvider messages={{}}>
      <AriaI18nProvider locale={locale}>{children}</AriaI18nProvider>
    </NextIntlClientProvider>
  );
}
