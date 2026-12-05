"use client";

import { lazy, Suspense, useEffect } from "react";

import { reportCaughtError } from "@/lib/report-caught-error";

// The error page for a failure in the locale layout itself (P0-14, D-032),
// such as the header or the cookie banner failing to render: inside the
// root layout, without the frame that just failed. Its content loads only
// when an error happens, because every page loads this boundary.

const BareErrorPage = lazy(() =>
  import("@/components/features/bare-error-page").then((module) => ({
    default: module.BareErrorPage,
  })),
);

export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => reportCaughtError(error), [error]);
  return (
    <Suspense fallback={null}>
      <BareErrorPage retry={retry} />
    </Suspense>
  );
}
