import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/server/security/headers";

const isDevelopment = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  // Don't advertise the framework in an X-Powered-By response header.
  poweredByHeader: false,
  // CLAUDE.md is the only agent instruction file. Without this, `next dev`
  // writes its own AGENTS.md into the repo root on every start.
  agentRules: false,
  experimental: {
    // Upgrades go through Renovate and the upgrade calendar (P0-07, P11-11),
    // not prompts from `next dev` and `next build`.
    agentUpgrade: false,
  },
  // Files named `page.dev.tsx` are routes under `next dev` only, such as the
  // /dev/ui token gallery (P0-11, D-024). A production build doesn't see
  // them as pages at all, so their code is never built or deployed.
  pageExtensions: isDevelopment ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
  turbopack: {
    rules: {
      // Tailwind CSS v4 through its Turbopack loader, as create-next-app
      // sets it up for Next.js 16.5. `as` keeps CSS Modules as modules.
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Security headers on every response, static files included (D-023). The
  // Content Security Policy carries a per-request nonce, so src/proxy.ts
  // sets it instead.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({ isDevelopment }),
      },
    ];
  },
};

export default nextConfig;
