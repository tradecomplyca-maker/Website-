import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // CLAUDE.md: no `any`. Parse external data with zod instead of casting.
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // D-016, D-025: Sentry sits behind src/server/monitoring (server code)
    // and src/lib/monitoring (the browser loader and the shared settings and
    // scrubber), so every report is scrubbed and a vendor change touches
    // those two folders only.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/monitoring/**", "src/lib/monitoring/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@sentry/*"],
              message:
                "Report errors with reportError from @/server/monitoring (D-025).",
            },
          ],
        },
      ],
    },
  },
  {
    // The browser's monitoring entry point runs on every page; server code
    // must never reach the client bundle through it.
    files: ["src/instrumentation-client.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@sentry/*"],
              message:
                "Load the SDK lazily through @/lib/monitoring/browser-sdk (D-025).",
            },
            {
              group: ["@/server/*", "./server/*", "server-only"],
              message: "Browser code never imports src/server.",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next, restated because this list replaces them.
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Test output.
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    ".lighthouseci/**",
  ]),
  // Last, as the Next.js docs recommend with Prettier. The configs above turn
  // on no formatting rules today; this keeps any added later from fighting
  // Prettier.
  prettier,
]);

export default eslintConfig;
