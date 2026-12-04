import type { NextConfig } from "next";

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
};

export default nextConfig;
