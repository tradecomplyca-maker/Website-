"use client";

import { lazy, Suspense, useEffect } from "react";

import { reportCaughtError } from "@/lib/report-caught-error";

// The error page for a page under a locale (P0-14, D-032): a page that
// fails shows this inside the header and footer, in the page's locale. Its
// messages reach the browser through src/i18n/client-messages.ts; its
// content loads only when an error happens, because every page loads this
// boundary.

const LocaleErrorContent = lazy(() =>
  import("@/components/features/locale-error-content").then((module) => ({
    default: module.LocaleErrorContent,
  })),
);

export default function LocaleError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => reportCaughtError(error), [error]);
  return (
    <Suspense fallback={null}>
      <LocaleErrorContent retry={retry} />
    </Suspense>
  );
}
