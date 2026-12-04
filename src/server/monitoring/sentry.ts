// The Sentry SDK on the server (P0-09a, D-025). Only ./index.ts loads this
// module, and only when monitoring is on. `@sentry/nextjs` resolves to its
// Node.js or its edge build to match the runtime.

import * as Sentry from "@sentry/nextjs";
import type { Instrumentation } from "next";

import type { MonitoringConfig } from "@/lib/monitoring/config";
import { sharedSentryOptions } from "@/lib/monitoring/options";

import type { ErrorContext } from "./index";

export function initSentry(config: MonitoringConfig): void {
  Sentry.init(sharedSentryOptions(config));
}

export function captureRequestError(
  ...args: Parameters<Instrumentation.onRequestError>
): void {
  Sentry.captureRequestError(...args);
}

export function captureError(
  error: unknown,
  { userId, tags }: ErrorContext,
): void {
  Sentry.captureException(error, {
    ...(userId !== undefined && { user: { id: userId } }),
    ...(tags !== undefined && { tags }),
  });
}
