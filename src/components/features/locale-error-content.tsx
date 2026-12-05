"use client";

import { ErrorContent } from "./error-content";
import { useErrorPageText } from "./error-page-text";

// The error page's content for a page under a locale (P0-14, D-032), in
// that locale, with its strings from the frame. Loaded by
// src/app/[locale]/error.tsx only when a page fails.

export function LocaleErrorContent({ retry }: { readonly retry: () => void }) {
  return <ErrorContent {...useErrorPageText()} retry={retry} />;
}
