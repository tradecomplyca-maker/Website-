// Sentry options shared by the browser and the server (P0-09a, D-025). Pure:
// it builds an options object and imports only types from the SDK, so the
// browser loads it lazily next to the SDK and the server uses it as well.

import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

import type { MonitoringConfig } from "./config";
import { scrubBreadcrumb, scrubEvent } from "./scrub";

// Enough to see what led to an error while an event stays well under the
// tunnel's size limit (src/server/monitoring/tunnel.ts).
const MAX_BREADCRUMBS = 30;

/**
 * Options every Sentry.init call gets: where errors go, their tags, what may
 * be collected, and the scrubber. Errors only: no tracesSampleRate, so no
 * performance data is sent (real-user Web Vitals come in P10-09), no trace
 * propagation, and no Session Replay or feedback widget.
 */
export function sharedSentryOptions(config: MonitoringConfig) {
  return {
    dsn: config.dsn.dsn,
    environment: config.environment,
    // Always present, even when undefined, so the SDK doesn't take a release
    // from somewhere else.
    release: config.release,
    sampleRate: 1,
    maxBreadcrumbs: MAX_BREADCRUMBS,
    // No trace headers on outgoing requests. Without this the server SDK adds
    // `sentry-trace` and `baggage` (our public key, release, environment and
    // a trace id) to every request it makes, to Stripe, Supabase and every
    // other vendor; P10-09 decides which of our own hosts get them.
    tracePropagationTargets: [],
    // No maxValueLength: the SDK would cut exception values before the
    // scrubber runs, possibly through a secret, so the scrubber cuts long
    // strings itself, after redacting them (MAX_STRING_LENGTH in ./scrub.ts).

    // What the SDK may collect. Its defaults include user details, cookies,
    // headers, bodies, query strings and local variables; all of it is off
    // except the User-Agent header. This replaces `sendDefaultPii`, which
    // SDK 11 removed.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      databaseQueryData: false,
      queues: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      graphQL: { document: false, variables: false },
    },
    beforeSend: (event: ErrorEvent): ErrorEvent => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb: Breadcrumb): Breadcrumb =>
      scrubBreadcrumb(breadcrumb),
  };
}
