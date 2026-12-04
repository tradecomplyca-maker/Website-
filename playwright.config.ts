import { defineConfig, devices } from "@playwright/test";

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
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutablePath
          ? { launchOptions: { executablePath: chromiumExecutablePath } }
          : {}),
      },
    },
  ],
  // Tests run against the production build, not the dev server, so they see
  // what users get. A fresh build is started every run; to test a server that
  // is already running, set PLAYWRIGHT_BASE_URL instead.
  webServer: externalBaseURL
    ? undefined
    : {
        command: `npm run build && npm run start -- --port ${localPort}`,
        url: localBaseURL,
        reuseExistingServer: false,
        timeout: 180_000,
      },
});
