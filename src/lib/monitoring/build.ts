// Build-time error monitoring settings for next.config.ts (P0-09a, D-025).
// Pure: it reads the environment it is given and returns what the build
// needs, so the unit tests can check every combination.

import type { SentryBuildOptions } from "@sentry/nextjs/config";

import {
  environmentFromVercelEnv,
  parseSentryDsn,
  releaseFromCommitEnv,
} from "./config";

/**
 * The build's environment variables. Monitoring reads NEXT_PUBLIC_SENTRY_DSN,
 * VERCEL_ENV, VERCEL_GIT_COMMIT_SHA, GITHUB_SHA, SENTRY_AUTH_TOKEN,
 * SENTRY_ORG and SENTRY_PROJECT.
 */
export type MonitoringBuildEnv = Readonly<Record<string, string | undefined>>;

export interface MonitoringBuild {
  /**
   * Values next.config.ts writes into the code through its `env` option, so
   * the browser and the server get the same environment and release. Empty
   * when there is none; src/lib/monitoring/config.ts reads them back.
   */
  builtValues: { MONITORING_ENVIRONMENT: string; MONITORING_RELEASE: string };
  /**
   * Variables next.config.ts sets in the build's own process before Sentry's
   * build step runs, for the tools that step starts.
   */
  buildProcessEnv: { SENTRY_CLI_NO_TELEMETRY: "1" };
  /** The options for `withSentryConfig`. */
  sentryOptions: SentryBuildOptions;
  /** Whether this build uploads source maps to Sentry. */
  uploadsSourceMaps: boolean;
  /** Misconfigurations to print during the build. Never contains a value. */
  warnings: string[];
}

function present(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function monitoringBuild(env: MonitoringBuildEnv): MonitoringBuild {
  const warnings: string[] = [];

  const dsnValue = present(env.NEXT_PUBLIC_SENTRY_DSN);
  if (dsnValue !== undefined && parseSentryDsn(dsnValue) === null) {
    warnings.push(
      "NEXT_PUBLIC_SENTRY_DSN is not a valid Sentry DSN, so error monitoring is off in this build.",
    );
  }

  const environment = environmentFromVercelEnv(env.VERCEL_ENV);
  if (environment === null) {
    warnings.push(
      "VERCEL_ENV is not production, preview or development, so error monitoring is off in this build.",
    );
  }

  const release = releaseFromCommitEnv({
    vercelGitCommitSha: env.VERCEL_GIT_COMMIT_SHA,
    githubSha: env.GITHUB_SHA,
  });

  // All three or nothing: a partial set uploads nothing and says so.
  const authToken = present(env.SENTRY_AUTH_TOKEN);
  const org = present(env.SENTRY_ORG);
  const project = present(env.SENTRY_PROJECT);
  const uploadsSourceMaps =
    authToken !== undefined && org !== undefined && project !== undefined;
  const credentialCount = [authToken, org, project].filter(
    (value) => value !== undefined,
  ).length;
  if (credentialCount > 0 && !uploadsSourceMaps) {
    warnings.push(
      "Source maps upload only when SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT are all set; this build uploads none.",
    );
  }

  const sentryOptions: SentryBuildOptions = {
    // Nothing about our builds goes to Sentry's own telemetry. This covers
    // the build plugin; the CLI it uploads with has its own, which only
    // SENTRY_CLI_NO_TELEMETRY turns off (buildProcessEnv below).
    telemetry: false,
    // Quiet unless it uploads, when the build log should show the upload.
    silent: !uploadsSourceMaps,
    ...(uploadsSourceMaps && { authToken, org, project }),
    release: {
      name: release,
      // Only a build that uploads creates the release in Sentry. `false`
      // also stops the SDK from naming a release after `git rev-parse`.
      create: uploadsSourceMaps && release !== undefined,
    },
    // Uploading builds generate browser source maps, upload them, then
    // delete them and strip their sourceMappingURL comments, so no map is
    // ever served. Other builds generate none and inject no debug ids.
    sourcemaps: uploadsSourceMaps
      ? { upload: true, injectDebugIds: true, delete: true }
      : { upload: false, injectDebugIds: false },
    widenClientFileUpload: true,
    bundleSizeOptimizations: {
      excludeDebugStatements: true,
      // No performance monitoring yet (P10-09), so the tracing code goes.
      excludeTracing: true,
      excludeReplayShadowDom: true,
      excludeReplayIframe: true,
      excludeReplayWorker: true,
    },
    // The browser would otherwise get a list of every route, admin pages
    // included; it only helps name performance transactions.
    routeManifestInjection: false,
    // Build-time instrumentation of server packages is for tracing.
    buildTimeInstrumentation: false,
    // That hook names navigation transactions, which are tracing too.
    suppressOnRouterTransitionStartWarning: true,
    // Our own tunnel at /api/monitoring replaces Sentry's managed one, which
    // Vercel builds would otherwise add with a catch-all rewrite and which
    // forwards visitors' IP addresses to Sentry. The option is deprecated
    // but is the only way to turn the managed tunnel off.
    tunnelRoute: false,
    // A Sentry outage or a bad token must not block a deploy: the build
    // goes on without the release or the maps, which are deleted either way.
    errorHandler: (error) => {
      console.warn(
        `Sentry release and source map upload failed; the build continues without them. ${error.message}`,
      );
    },
  };

  return {
    builtValues: {
      MONITORING_ENVIRONMENT: environment ?? "",
      MONITORING_RELEASE: release ?? "",
    },
    // The `sentry` CLI that uploads source maps and creates the release
    // reports on itself to Sentry's own project by default: our org and
    // project names, the command and its flags, CI and runtime details. Off
    // in every build, whatever the environment says.
    buildProcessEnv: { SENTRY_CLI_NO_TELEMETRY: "1" },
    sentryOptions,
    uploadsSourceMaps,
    warnings,
  };
}
