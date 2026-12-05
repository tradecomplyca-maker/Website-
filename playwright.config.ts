import { defineConfig, devices } from "@playwright/test";

import { monitoringTestEnv } from "./tests/e2e/fixtures/monitoring-env";
import { securityTxtTestEnv } from "./tests/e2e/fixtures/security-txt-env";
import {
  RESPONSIVE_TAG_PATTERN,
  responsiveProjects,
} from "./tests/e2e/support/viewports";

/** Reads an optional environment variable, treating an empty value as unset. */
function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

const isCI = Boolean(process.env.CI);
// Not 3000, so a running `npm run dev` or another local app is never tested
// by mistake.
const localPort = 3100;
const localBaseURL = `http://localhost:${localPort}`;

// Set to test an already running deployment, such as a preview deploy.
// When set, no local server is started.
const externalBaseURL = optionalEnv("PLAYWRIGHT_BASE_URL");

// Vercel's Protection Bypass for Automation secret, for testing a protected
// preview deployment (CI's e2e-preview workflow). Only used with
// PLAYWRIGHT_BASE_URL; the local server never gets it.
const vercelBypassSecret = externalBaseURL
  ? optionalEnv("VERCEL_AUTOMATION_BYPASS_SECRET")
  : undefined;

// Playwright sends these with every request the browser makes, to any
// origin. That is safe while pages load nothing from other origins; once
// they do (Stripe, PostHog), scope the header to the deployment's origin
// with a route in a shared fixture instead (D-021). Sentry reports go
// through the same-origin tunnel (D-025), so they don't count.
const vercelBypassHeaders: Record<string, string> | undefined =
  vercelBypassSecret
    ? {
        "x-vercel-protection-bypass": vercelBypassSecret,
        // Keeps the Vercel Toolbar out of the page: it injects inline
        // styles and a vercel.live frame that our CSP rightly blocks.
        "x-vercel-skip-toolbar": "1",
        // No x-vercel-set-bypass-cookie: Playwright already sends the bypass
        // header with every request, and that setting answers with a redirect
        // and a _vercel_jwt cookie, which the no-redirect and no-cookie tests
        // would report as ours.
      }
    : undefined;

// Set to use an already installed Chromium when the browser revision bundled
// with this @playwright/test version isn't installed.
const chromiumExecutablePath = optionalEnv(
  "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH",
);

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: externalBaseURL ?? localBaseURL,
    // Traces record request headers, so none are kept while the bypass
    // secret is in use.
    trace: vercelBypassHeaders ? "off" : "on-first-retry",
    ...(vercelBypassHeaders ? { extraHTTPHeaders: vercelBypassHeaders } : {}),
  },
  projects: [
    {
      name: "chromium",
      // Page layout tests run in the six responsive projects instead.
      grepInvert: RESPONSIVE_TAG_PATTERN,
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutablePath
          ? { launchOptions: { executablePath: chromiumExecutablePath } }
          : {}),
      },
    },
    // The responsive harness (P0-18, D-026): tests tagged @responsive run at
    // 320, 375, 768, 1024, 1280 and 1920 px (tests/e2e/support/viewports.ts).
    ...responsiveProjects(chromiumExecutablePath),
  ],
  // Tests run against the production build, not the dev server, so they see
  // what users get. A fresh build is started every run; to test a server that
  // is already running, set PLAYWRIGHT_BASE_URL instead.
  webServer: externalBaseURL
    ? undefined
    : {
        command: `npm run build && npm run start -- --port ${localPort}`,
        // Added to the environment of both the build and the server, so the
        // security.txt test reads a configured file and error monitoring
        // reports to the test's own receiver. Its VERCEL_ENV=preview also
        // makes the build serve the en-XA pseudo-locale, as a Vercel preview
        // does (src/i18n/locales.ts, D-031).
        env: { ...securityTxtTestEnv, ...monitoringTestEnv },
        url: localBaseURL,
        reuseExistingServer: false,
        timeout: 180_000,
      },
});
