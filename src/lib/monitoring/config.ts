// Error monitoring settings (P0-09a, D-025): which Sentry project errors go
// to, and the environment and release they are tagged with. Pure functions
// with no secrets: next.config.ts runs them at build time, and the browser
// (src/instrumentation-client.ts) and the server (src/server/monitoring) run
// them again on the values the build wrote into the code. Anything unexpected
// turns monitoring off rather than sending errors to the wrong place.

export const MONITORING_ENVIRONMENTS = [
  "production",
  "preview",
  "development",
] as const;

export type MonitoringEnvironment = (typeof MONITORING_ENVIRONMENTS)[number];

/** A Sentry DSN, split into the parts the SDK, the tunnel and the tests need. */
export interface SentryDsn {
  /** The DSN in Sentry's own normal form, as it appears in envelope headers. */
  dsn: string;
  protocol: "https:" | "http:";
  /** Host name, with the port when the DSN has one. */
  host: string;
  /** Path in front of the project id, without a trailing slash; usually empty. */
  path: string;
  projectId: string;
  publicKey: string;
}

export interface MonitoringConfig {
  dsn: SentryDsn;
  environment: MonitoringEnvironment;
  /** The commit the build came from; undefined when the build had none. */
  release: string | undefined;
}

// Sentry's client keys are 32 hexadecimal characters.
const PUBLIC_KEY_PATTERN = /^[0-9a-f]{32}$/;
const PROJECT_ID_PATTERN = /^[1-9][0-9]{0,18}$/;
// Empty, or path segments that are not empty: /relay, /a/b.
const PATH_PATTERN = /^(?:\/[^/]+)*$/;
// A git commit id, short or full, SHA-1 or SHA-256.
const COMMIT_SHA_PATTERN = /^[0-9a-f]{7,64}$/;

// Plain http only for a receiver on this machine (local checks and the
// end-to-end test); everything else must use https.
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** `new URL` without throwing. Not `URL.canParse`: Safari added it in 17. */
function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Parses a DSN such as `https://<32 hex key>@o1.ingest.us.sentry.io/123`.
 * Returns null for anything else, including a DSN with the legacy secret
 * key, a query, a fragment or a non-numeric project id.
 */
export function parseSentryDsn(value: string | undefined): SentryDsn | null {
  const text = value?.trim();
  const url = text ? parseUrl(text) : null;
  if (url === null || /\s/.test(text ?? "")) {
    return null;
  }

  const isSecure = url.protocol === "https:";
  const isLocal = url.protocol === "http:" && LOCAL_HOSTNAMES.has(url.hostname);
  if (!isSecure && !isLocal) {
    return null;
  }
  if (
    !PUBLIC_KEY_PATTERN.test(url.username) ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    return null;
  }

  const lastSlash = url.pathname.lastIndexOf("/");
  const path = url.pathname.slice(0, lastSlash);
  const projectId = url.pathname.slice(lastSlash + 1);
  if (!PROJECT_ID_PATTERN.test(projectId) || !PATH_PATTERN.test(path)) {
    return null;
  }

  const protocol = isSecure ? "https:" : "http:";
  return {
    dsn: `${protocol}//${url.username}@${url.host}${path}/${projectId}`,
    protocol,
    host: url.host,
    path,
    projectId,
    publicKey: url.username,
  };
}

/**
 * Where events for a DSN go: Sentry's envelope endpoint for the project. The
 * same-origin tunnel posts here; the URL comes only from our own DSN.
 */
export function envelopeUrl(dsn: SentryDsn): string {
  const query = new URLSearchParams({
    sentry_key: dsn.publicKey,
    sentry_version: "7",
  });
  return `${dsn.protocol}//${dsn.host}${dsn.path}/api/${dsn.projectId}/envelope/?${query}`;
}

function isMonitoringEnvironment(
  value: string,
): value is MonitoringEnvironment {
  return MONITORING_ENVIRONMENTS.some((environment) => environment === value);
}

/**
 * Build time: the environment from Vercel's `VERCEL_ENV`. Unset means a build
 * outside Vercel (a laptop or CI), which is development. Any other value is
 * unexpected, and turns monitoring off (null).
 */
export function environmentFromVercelEnv(
  vercelEnv: string | undefined,
): MonitoringEnvironment | null {
  const value = vercelEnv?.trim();
  if (!value) {
    return "development";
  }
  return isMonitoringEnvironment(value) ? value : null;
}

export interface CommitEnv {
  /** Vercel's VERCEL_GIT_COMMIT_SHA. */
  vercelGitCommitSha: string | undefined;
  /** GitHub Actions' GITHUB_SHA. */
  githubSha: string | undefined;
}

/**
 * Build time: the release is the commit being built, from Vercel or else from
 * GitHub Actions. A value that isn't a commit id gives no release, so a
 * mistyped variable never becomes a release name.
 */
export function releaseFromCommitEnv({
  vercelGitCommitSha,
  githubSha,
}: CommitEnv): string | undefined {
  const commit = (
    vercelGitCommitSha?.trim() || githubSha?.trim()
  )?.toLowerCase();
  return commit && COMMIT_SHA_PATTERN.test(commit) ? commit : undefined;
}

/**
 * Runtime: the release the build wrote into the code, checked again. Anything
 * but a commit id means no release; reports are then only untagged.
 */
export function parseRelease(value: string | undefined): string | undefined {
  const release = value?.trim();
  return release && COMMIT_SHA_PATTERN.test(release) ? release : undefined;
}

export interface BuiltMonitoringValues {
  /** NEXT_PUBLIC_SENTRY_DSN. */
  dsn: string | undefined;
  /** The environment next.config.ts resolved; empty when it found none. */
  environment: string | undefined;
  /** The release next.config.ts resolved; empty when it found none. */
  release: string | undefined;
}

/**
 * Runtime, in the browser and on the server: the settings the build wrote
 * into the code, checked again. Null means monitoring is off: no SDK is
 * loaded and nothing is sent.
 */
export function readMonitoringConfig({
  dsn,
  environment,
  release,
}: BuiltMonitoringValues): MonitoringConfig | null {
  const parsedDsn = parseSentryDsn(dsn);
  const environmentName = environment?.trim() ?? "";
  if (parsedDsn === null || !isMonitoringEnvironment(environmentName)) {
    return null;
  }
  return {
    dsn: parsedDsn,
    environment: environmentName,
    release: parseRelease(release),
  };
}
