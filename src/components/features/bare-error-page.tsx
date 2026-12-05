"use client";

import en from "@/i18n/messages/en.json";

import { ErrorContent } from "./error-content";

// The error page when the frame around pages failed too (P0-14, D-032):
// src/app/error.tsx, for an error in the locale layout, and
// src/app/global-error.tsx, for one in the root layout. Neither has the
// frame's translated strings, so this brings its own, in English: the
// locale can't be trusted once the code that reads it has failed. Loaded
// only when such an error happens. React's <title> names the tab, because
// these boundaries can't export metadata.

export function BareErrorPage({ retry }: { readonly retry: () => void }) {
  return (
    <main>
      <title>{en.ErrorPage.title}</title>
      <ErrorContent text={en.ErrorPage} homeHref="/" retry={retry} />
    </main>
  );
}
