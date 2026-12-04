// Browser error monitoring (P0-09a, D-025). Next.js runs this file before the
// page hydrates, on every page.
//
// It stays small: the Sentry SDK is downloaded only when the page has its
// first uncaught error or unhandled promise rejection. Visitors who hit no
// error never download it, so monitoring costs every page only this file,
// about 1 KB gzipped of the script budget (.claude/rules/ui.md). The price
// is that breadcrumbs start when the SDK loads, so the first error on a
// page arrives without them.
//
// Without a valid DSN and environment in the build, monitoring is off:
// nothing is listened for, loaded or sent, and nothing is logged. (Without a
// valid release, reports are only untagged.) This file reads neither the
// release nor anything else that changes with each deploy, so the chunk it
// ends up in, which every page loads, keeps its file name and stays cached.

import {
  readMonitoringConfig,
  type MonitoringConfig,
} from "@/lib/monitoring/config";

// Our same-origin route that forwards reports to Sentry
// (src/app/api/monitoring), so the Content Security Policy needs no Sentry
// origin.
const TUNNEL_PATH = "/api/monitoring";

// Errors kept while the SDK downloads; the rest of a burst is dropped.
const MAX_QUEUED_ERRORS = 10;

interface UncaughtError {
  error: unknown;
  mechanism: "onerror" | "onunhandledrejection";
}

function watchForErrors(config: MonitoringConfig): void {
  const queued: UncaughtError[] = [];
  let isLoading = false;

  async function loadSdk(): Promise<void> {
    try {
      const [Sentry, { sharedSentryOptions }] = await Promise.all([
        import("@/lib/monitoring/browser-sdk"),
        import("@/lib/monitoring/options"),
      ]);
      Sentry.init({
        ...sharedSentryOptions({ ...config, release: Sentry.release }),
        tunnel: TUNNEL_PATH,
        // A session that starts at the first error would count every page
        // view it covers as errored.
        integrations: (defaults) =>
          defaults.filter(
            (integration) => integration.name !== "BrowserSession",
          ),
      });
      // The SDK's own handlers report every error from here on.
      stopWatching();
      for (const { error, mechanism } of queued.splice(0)) {
        Sentry.captureException(error, {
          mechanism: { type: mechanism, handled: false },
        });
      }
    } catch {
      // The SDK didn't load (offline, or a newer deploy removed the file).
      // Give up quietly for this page.
      stopWatching();
      queued.length = 0;
    }
  }

  function record(uncaught: UncaughtError): void {
    if (queued.length < MAX_QUEUED_ERRORS) {
      queued.push(uncaught);
    }
    if (!isLoading) {
      isLoading = true;
      void loadSdk();
    }
  }

  function onError(event: ErrorEvent): void {
    record({ error: event.error ?? event.message, mechanism: "onerror" });
  }

  function onUnhandledRejection(event: PromiseRejectionEvent): void {
    record({ error: event.reason, mechanism: "onunhandledrejection" });
  }

  function stopWatching(): void {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onUnhandledRejection);
  }

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);
}

const config = readMonitoringConfig({
  // Written into the code at build time (next.config.ts). Neither changes
  // from one deploy to the next, so this chunk keeps its file name.
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.MONITORING_ENVIRONMENT,
  // The release does change, so only the lazily loaded chunk reads it
  // (@/lib/monitoring/browser-sdk).
  release: undefined,
});

if (config !== null) {
  watchForErrors(config);
}
