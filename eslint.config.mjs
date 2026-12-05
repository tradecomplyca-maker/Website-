import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

// Imports of the Sentry SDK, allowed only in the two monitoring folders.
const SENTRY_IMPORTS = {
  group: ["@sentry/*"],
  message: "Report errors with reportError from @/server/monitoring (D-025).",
};

// Imports of field encryption, allowed only inside src/server (D-033).
const FIELD_CRYPTO_IMPORTS = {
  group: [
    "@/server/crypto",
    "@/server/crypto/*",
    "**/server/crypto",
    "**/server/crypto/*",
  ],
  message:
    "Encrypt and decrypt fields only in src/server, next to the query (D-019, D-033).",
};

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
    // those two folders only. D-019, D-033: field encryption is imported
    // only inside src/server, so decrypted values never reach code that may
    // run in the browser. One rule's options replace another's for the same
    // file, so each block below lists every pattern that applies to it.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/**", "src/lib/monitoring/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [SENTRY_IMPORTS, FIELD_CRYPTO_IMPORTS] },
      ],
    },
  },
  {
    files: ["src/server/**/*.{ts,tsx}"],
    ignores: ["src/server/monitoring/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [SENTRY_IMPORTS] }],
    },
  },
  {
    files: ["src/lib/monitoring/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [FIELD_CRYPTO_IMPORTS] }],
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
