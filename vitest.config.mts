import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the `@/*` alias from tsconfig.json, the same way Next.js does.
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    server: {
      deps: {
        // next-intl's ESM build imports `next/server` without a file
        // extension, which Node's own loader can't resolve in a package
        // without an exports map. Vite resolves it when it bundles the
        // package (next-intl's testing docs).
        inline: ["next-intl"],
      },
    },
  },
});
