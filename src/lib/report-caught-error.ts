// Hands an error an error boundary caught to the browser's monitoring
// loader (src/instrumentation-client.ts, D-025, D-032). The loader listens
// for errors that reach `window`, and an error a boundary catches never
// does. A Server Component error arrives with a `digest` and was already
// reported by the server (src/instrumentation.ts), so it isn't sent twice.
// For the boundaries in src/app only: it calls `window.reportError`.
export function reportCaughtError(error: unknown): void {
  const fromServer =
    error instanceof Error && "digest" in error && error.digest !== undefined;
  if (!fromServer) window.reportError(error);
}
