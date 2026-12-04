import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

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

  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
