import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

import { servesPseudoLocale } from "./src/i18n/locales";
import { monitoringBuild } from "./src/lib/monitoring/build";
import { buildSecurityHeaders } from "./src/server/security/headers";

const isDevelopment = process.env.NODE_ENV === "development";

// Files named `route.e2e.ts` are routes only in builds for the end-to-end
// tests, which set E2E_TEST_ROUTES=1 (playwright.config.ts), and never on
// Vercel. They fail on purpose so the tests can check error monitoring
// (P0-09a, D-025); any other build doesn't see them at all.
const includesTestRoutes =
  process.env.E2E_TEST_ROUTES === "1" && !process.env.VERCEL;

// Error monitoring (P0-09a, D-025): the environment, release and source map
// settings for this build, from its environment variables.
const monitoring = monitoringBuild(process.env);
for (const warning of monitoring.warnings) {
  console.warn(warning);
}
// Read by the Sentry CLI when the build uploads source maps, which happens in
// this process after the config is loaded.
Object.assign(process.env, monitoring.buildProcessEnv);

const nextConfig: NextConfig = {
  // Don't advertise the framework in an X-Powered-By response header.
  poweredByHeader: false,
  // CLAUDE.md is the only agent instruction file. Without this, `next dev`
  // writes its own AGENTS.md into the repo root on every start.
  agentRules: false,
  env: {
    // The monitoring environment and release, resolved once above and
    // written into the browser and server code alike, so both tag errors
    // the same way.
    ...monitoring.builtValues,
    // Whether this build routes the en-XA pseudo-locale (D-026, D-031):
    // preview, test and development builds only, never production
    // (src/i18n/locales.ts). Written in at build time, so the proxy and the
    // pages agree and nothing set at runtime can turn it on.
    I18N_PSEUDO_LOCALE: servesPseudoLocale(process.env) ? "1" : "",
  },
  experimental: {
    // Upgrades go through Renovate and the upgrade calendar (P0-07, P11-11),
    // not prompts from `next dev` and `next build`.
    agentUpgrade: false,
  },
  // Files named `page.dev.tsx` are routes under `next dev` only, such as the
  // /dev/ui token gallery (P0-11, D-024). A production build doesn't see
  // them as pages at all, so their code is never built or deployed.
  pageExtensions: [
    ...(isDevelopment ? ["dev.tsx"] : []),
    ...(includesTestRoutes ? ["e2e.ts"] : []),
    "tsx",
    "ts",
  ],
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

// next-intl (P0-13, D-031): points its server functions at the request
// config, src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Sentry's build step: release, source map upload (only with all three
// SENTRY_* credentials) and bundle size options (src/lib/monitoring/build.ts).
const config = withSentryConfig(
  withNextIntl(nextConfig),
  monitoring.sentryOptions,
);

// withSentryConfig turns on Next.js's clientTraceMetadata experiment, which
// writes `sentry-trace` and `baggage` meta tags (the release, environment,
// public key and a trace id) into every page for the browser SDK's tracing.
// There is no tracing until P10-09 (D-025), so the tags would only add bytes.
delete config.experimental?.clientTraceMetadata;

export default config;
