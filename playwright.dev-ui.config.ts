import { defineConfig } from "@playwright/test";

import { responsiveProjects } from "./tests/e2e/support/viewports";

// The /dev/ui component tests (P0-12a, D-026, D-027): axe, keyboard and the
// layout-safety check on every UI primitive at the six test widths.
//
// /dev/ui is a development-only page (D-024): a production build doesn't
// contain it, so these tests run against `next dev`, unlike the main suite
// in playwright.config.ts, which tests the production build. Run with
// `npm run test:e2e:dev-ui`.

/** Reads an optional environment variable, treating an empty value as unset. */
function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

const isCI = Boolean(process.env.CI);
// Not 3000 (`npm run dev`), 3100 (the main suite) or 3200 (Lighthouse CI),
// so a run never tests another local server by mistake.
const port = 3300;
const baseURL = `http://localhost:${port}`;

// Set to use an already installed Chromium when the browser revision bundled
// with this @playwright/test version isn't installed.
const chromiumExecutablePath = optionalEnv(
  "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH",
);

export default defineConfig({
  testDir: "./tests/dev-ui",
  // Its own output folders, so a run doesn't empty the main suite's results
  // or its screenshot matrix (test-results/screenshots), which CI uploads.
  outputDir: "./test-results/dev-ui",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // `next dev` compiles the page on its first request.
  timeout: 60_000,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report/dev-ui" }],
  ],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  // Only the six widths: every test here is tagged @responsive.
  projects: responsiveProjects(chromiumExecutablePath),
  webServer: {
    command: `npm run dev -- --port ${port}`,
    // Ready once the gallery itself has compiled and answers.
    url: `${baseURL}/dev/ui`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
