"use client";

import { lazy, Suspense, useEffect } from "react";

import { DEFAULT_LOCALE } from "@/i18n/default-locale";
import { reportCaughtError } from "@/lib/report-caught-error";
import { inter, jetbrainsMono } from "@/styles/fonts";
import "@/styles/globals.css";

// The last resort (P0-14, D-032): an error in the root layout replaces it
// with this document, so it brings its own <html>, styles and fonts. It
// follows the operating system's theme: the saved theme is in a cookie only
// the server reads. Its content, with React's <title> for the tab (a
// global-error can't export metadata), loads only when such an error
// happens, because every page loads this boundary.

const BareErrorPage = lazy(() =>
  import("@/components/features/bare-error-page").then((module) => ({
    default: module.BareErrorPage,
  })),
);

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => reportCaughtError(error), [error]);
  return (
    <html
      lang={DEFAULT_LOCALE}
      dir="ltr"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <Suspense fallback={null}>
          <BareErrorPage retry={retry} />
        </Suspense>
      </body>
    </html>
  );
}
