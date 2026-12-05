import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";

import { SiteShell } from "@/components/features/site-shell";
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
  // as /api, /dev or /favicon.ico, arrives with another value: a 404, shown
  // by the root 404 page (src/app/not-found.tsx).
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // The header, footer, cookie banner and the messages client components
  // need (src/i18n/client-messages.ts) wrap every page (P0-14, D-032).
  return <SiteShell locale={locale}>{children}</SiteShell>;
}
