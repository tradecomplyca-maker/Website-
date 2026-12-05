import type { Metadata } from "next";
import { getLocale } from "next-intl/server";

import {
  NotFoundContent,
  notFoundTitle,
} from "@/components/features/not-found-content";
import { SiteShell } from "@/components/features/site-shell";

// The 404 page for every address no route matches (P0-14, D-031, D-032),
// such as /no-such-page, /en-XA/no-such-page or /api/no-such-route, and for
// /api, /dev or /favicon.ico, which Next.js matches as a locale that the
// locale layout then refuses. It replaces Next's built-in page, whose
// inline style the Content Security Policy blocks, and wraps itself in the
// same frame as every other page, in the locale src/proxy.ts read from the
// address (English outside the locale routes, src/i18n/request.ts).

// No robots tag of its own: Next.js adds `noindex` to every 404 response.
export async function generateMetadata(): Promise<Metadata> {
  return { title: await notFoundTitle() };
}

export default async function RootNotFound() {
  return (
    <SiteShell locale={await getLocale()}>
      <NotFoundContent />
    </SiteShell>
  );
}
