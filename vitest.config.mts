import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the `@/*` alias from tsconfig.json, the same way Next.js does.
    tsconfigPaths: true,
    alias: {
      // Next.js resolves `server-only` itself (it isn't an npm dependency
      // here): to an empty module in server code and to a module that throws
      // in client code. Unit tests run as server code, so they get Next.js's
      // own empty module.
      "server-only": fileURLToPath(
        new URL(
          "./node_modules/next/dist/compiled/server-only/empty.js",
          import.meta.url,
        ),
      ),
    },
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
