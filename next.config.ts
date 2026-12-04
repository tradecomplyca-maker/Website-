import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/server/security/headers";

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
  // Security headers on every response, static files included (D-023). The
  // Content Security Policy carries a per-request nonce, so src/proxy.ts
  // sets it instead.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isDevelopment: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
};

export default nextConfig;
