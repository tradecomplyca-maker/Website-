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
