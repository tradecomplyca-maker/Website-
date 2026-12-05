import type { Metadata } from "next";

import {
  NotFoundContent,
  notFoundTitle,
} from "@/components/features/not-found-content";

// The 404 page for an address under a locale (P0-14, D-032), inside the
// locale layout's header and footer. Next.js answers it with status 404.

// No robots tag of its own: Next.js adds `noindex` to every 404 response.
export async function generateMetadata(): Promise<Metadata> {
  return { title: await notFoundTitle() };
}

export default function LocaleNotFound() {
  return <NotFoundContent />;
}
