// Error monitoring on the server (P0-09a, D-025): the one interface server
// code reports errors through. Sentry sits behind it (D-016):
// ./sentry.ts is the only server module that imports the SDK, and it is
// loaded only when monitoring is on, so with monitoring off our server code
// never starts the SDK. (`next start` also loads next.config.ts, whose
// `@sentry/nextjs/config` import brings Sentry's build packages into the
// server process either way; D-025 records what that costs.)

import type { Instrumentation } from "next";

import {
  readMonitoringConfig,
  type MonitoringConfig,
} from "@/lib/monitoring/config";

/** What an error report may say about its circumstances. */
export interface ErrorContext {
  /** The pseudonymous internal user id; never an email address or name. */
  userId?: string;
  /** Short, non-personal labels to search by, such as a job name. */
  tags?: Record<string, string>;
}

/**
 * The settings the build wrote into the code, or null when monitoring is off.
 * The same values as in the browser (next.config.ts).
 */
export function getMonitoringConfig(): MonitoringConfig | null {
  return readMonitoringConfig({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.MONITORING_ENVIRONMENT,
    release: process.env.MONITORING_RELEASE,
  });
}

/** Starts monitoring in this server process. Called once, by src/instrumentation.ts. */
export async function startMonitoring(): Promise<void> {
  const config = getMonitoringConfig();
  if (config === null) {
    // The build already warned about a DSN it couldn't use; nothing to add.
    return;
  }
  const { initSentry } = await import("./sentry");
  initSentry(config);
}

/** Reports an error Next.js caught while rendering or handling a request. */
export async function reportRequestError(
  ...args: Parameters<Instrumentation.onRequestError>
): Promise<void> {
  if (getMonitoringConfig() === null) {
    return;
  }
  const { captureRequestError } = await import("./sentry");
  captureRequestError(...args);
}

/**
 * Reports an error that server code caught and handled, such as a failed
 * background job. The user sees a plain message; the details go here.
 */
export async function reportError(
  error: unknown,
  context: ErrorContext = {},
): Promise<void> {
  if (getMonitoringConfig() === null) {
    return;
  }
  const { captureError } = await import("./sentry");
  captureError(error, context);
}
