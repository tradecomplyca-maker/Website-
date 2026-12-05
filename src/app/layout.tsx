import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { localeDirection } from "@/i18n/direction";
import { THEME_COOKIE, themeAttribute } from "@/lib/theme";
import { requestNonce } from "@/server/security/nonce";
import { inter, jetbrainsMono } from "@/styles/fonts";
import "@/styles/globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return { title: t("title"), description: t("description") };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  // Every page renders per request, so its scripts carry the Content Security
  // Policy nonce the proxy made for that request. A page prerendered at build
  // time has no nonce, and the policy would block its scripts (D-023).
  await connection();

  // React Aria adds one small <style> element when a pressable control
  // first renders. It reads the nonce from this meta tag so the policy lets
  // the style in (D-027). Browsers hide a nonce attribute's value from
  // getAttribute() and CSS selectors once the page loads, so the tag doesn't
  // expose it to injected markup; React Aria reads the element's `nonce`
  // property, which keeps it.
  const nonce = await requestNonce();

  // The locale src/proxy.ts resolved from the address (src/i18n/request.ts):
  // the page's language and direction for browsers, screen readers and the
  // logical CSS properties. English outside the locale routes (D-031).
  const locale = await getLocale();

  // The theme the visitor picked in the footer (P0-14, D-024, D-032), set
  // on <html> by the server so the page arrives in it, with no script and
  // no flash. Without a choice there is no data-theme attribute and the
  // operating system's preference decides.
  const theme = themeAttribute((await cookies()).get(THEME_COOKIE)?.value);

  // The font classes define --font-inter and --font-jetbrains-mono, which the
  // stylesheet's font tokens read.
  return (
    <html
      lang={locale}
      dir={localeDirection(locale)}
      data-theme={theme}
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>{nonce ? <meta name="csp-nonce" nonce={nonce} /> : null}</head>
      <body>{children}</body>
    </html>
  );
}
