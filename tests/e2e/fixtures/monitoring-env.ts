// Settings the local test server is built and started with
// (playwright.config.ts), so the error monitoring test (monitoring.spec.ts)
// can catch what Sentry would receive. The DSN points at a receiver the test
// runs on this machine; the key and the commit are made up.
export const MONITORING_RECEIVER_PORT = 3102;
export const MONITORING_PROJECT_ID = "42";
export const MONITORING_PUBLIC_KEY = "0123456789abcdef0123456789abcdef";
export const MONITORING_TEST_RELEASE =
  "5e47e5e47e5e47e5e47e5e47e5e47e5e47e5e47e";

export const monitoringTestEnv = {
  NEXT_PUBLIC_SENTRY_DSN: `http://${MONITORING_PUBLIC_KEY}@localhost:${MONITORING_RECEIVER_PORT}/${MONITORING_PROJECT_ID}`,
  // Checks that the environment and release come from Vercel's variables.
  // A preview build also serves the en-XA pseudo-locale (D-031), which the
  // layout and i18n tests visit.
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_SHA: MONITORING_TEST_RELEASE,
  // Builds the route that fails on purpose (src/app/api/e2e/server-error).
  E2E_TEST_ROUTES: "1",
};
