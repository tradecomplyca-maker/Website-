import "server-only";

import { parseRelease } from "@/lib/monitoring/config";

// Analytics settings (P10-07, D-034). Off unless both variables are set and
// valid, so a deployment without a PostHog project makes no network call
// and reads nothing from the request. Read on each call, which is cheap and
// lets tests switch analytics on and off.

/**
 * The only hosts events go to: PostHog Cloud's US and EU ingestion
 * endpoints. An exact list, not a pattern, so a typo or a changed setting
 * can't send visitors' events to some other server.
 */
export const ALLOWED_POSTHOG_HOSTS = [
  "https://us.i.posthog.com",
  "https://eu.i.posthog.com",
] as const;

/**
 * A PostHog project token (`phc_…`). It is public by design, but checking
 * the prefix also stops a personal API key (`phx_…`), which is a secret
 * with full account access, from being put here by mistake. Letters and
 * digits only also keeps it a valid header value.
 */
const PROJECT_KEY_PATTERN = /^phc_[A-Za-z0-9]{16,128}$/;

/** The capture API version 1 path, which needs a uuid on every event. */
const CAPTURE_PATH = "/i/v1/analytics/events";

export interface AnalyticsConfig {
  readonly projectKey: string;
  readonly captureUrl: string;
}

export type AnalyticsSetting = "POSTHOG_PROJECT_KEY" | "POSTHOG_HOST";

export type AnalyticsConfigResult =
  | { readonly status: "on"; readonly config: AnalyticsConfig }
  | { readonly status: "off" }
  /** Set but unusable; names the variable, never its value. */
  | { readonly status: "invalid"; readonly setting: AnalyticsSetting };

function isAllowedHost(
  host: string,
): host is (typeof ALLOWED_POSTHOG_HOSTS)[number] {
  return (ALLOWED_POSTHOG_HOSTS as readonly string[]).includes(host);
}

/** Reads POSTHOG_PROJECT_KEY and POSTHOG_HOST. */
export function readAnalyticsConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AnalyticsConfigResult {
  const projectKey = env.POSTHOG_PROJECT_KEY?.trim() ?? "";
  const host = env.POSTHOG_HOST?.trim() ?? "";
  if (projectKey === "" && host === "") return { status: "off" };
  if (!PROJECT_KEY_PATTERN.test(projectKey)) {
    return { status: "invalid", setting: "POSTHOG_PROJECT_KEY" };
  }
  if (!isAllowedHost(host)) {
    return { status: "invalid", setting: "POSTHOG_HOST" };
  }
  return {
    status: "on",
    config: { projectKey, captureUrl: `${host}${CAPTURE_PATH}` },
  };
}

/**
 * `app_version`: the commit's short hash, from the release next.config.ts
 * writes into the build (D-025), or "unknown" for a build without one,
 * such as a local `next build`. The default reads `process.env.MONITORING_RELEASE`
 * by its full name, because that is the form Next.js replaces at build time.
 */
export function appVersion(
  release: string | undefined = process.env.MONITORING_RELEASE,
): string {
  return parseRelease(release)?.slice(0, 7) ?? "unknown";
}
