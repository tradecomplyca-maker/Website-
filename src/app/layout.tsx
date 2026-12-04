import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { requestNonce } from "@/server/security/nonce";
import { inter, jetbrainsMono } from "@/styles/fonts";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "AI Market",
  description:
    "A security-checked marketplace for digital products: AI agents, MCP servers, APIs, repos, apps, templates, data and services.",
};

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

  // The font classes define --font-inter and --font-jetbrains-mono, which the
  // stylesheet's font tokens read. No data-theme attribute: the operating
  // system's preference decides until a saved choice sets one (P0-14).
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>{nonce ? <meta name="csp-nonce" nonce={nonce} /> : null}</head>
      <body>{children}</body>
    </html>
  );
}
