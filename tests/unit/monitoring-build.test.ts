import { describe, expect, it } from "vitest";

import { monitoringBuild } from "@/lib/monitoring/build";

const HEX_DIGITS = "0123456789abcdef";
const KEY = HEX_DIGITS.repeat(2);
const DSN = `https://${KEY}@o12.ingest.us.sentry.io/4501`;
const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
// Made-up credentials; the token is never a real one.
const UPLOAD = {
  SENTRY_AUTH_TOKEN: "sntrys_test_only_not_a_real_token",
  SENTRY_ORG: "ai-market",
  SENTRY_PROJECT: "web",
};

describe("monitoringBuild", () => {
  it("writes the environment and release into the code for browser and server", () => {
    expect(
      monitoringBuild({
        NEXT_PUBLIC_SENTRY_DSN: DSN,
        VERCEL_ENV: "production",
        VERCEL_GIT_COMMIT_SHA: SHA,
      }).builtValues,
    ).toEqual({
      MONITORING_ENVIRONMENT: "production",
      MONITORING_RELEASE: SHA,
    });
  });

  it("falls back to GitHub's commit, and to development outside Vercel", () => {
    expect(monitoringBuild({ GITHUB_SHA: SHA }).builtValues).toEqual({
      MONITORING_ENVIRONMENT: "development",
      MONITORING_RELEASE: SHA,
    });
  });

  it("writes empty values when there is no environment or release", () => {
    const build = monitoringBuild({ VERCEL_ENV: "staging" });
    expect(build.builtValues).toEqual({
      MONITORING_ENVIRONMENT: "",
      MONITORING_RELEASE: "",
    });
    expect(build.warnings).toEqual([expect.stringContaining("VERCEL_ENV")]);
  });

  it("warns about a DSN it can't use, without printing it", () => {
    const build = monitoringBuild({
      NEXT_PUBLIC_SENTRY_DSN: "https://secret@example.com",
    });
    expect(build.warnings).toEqual([
      expect.stringContaining("NEXT_PUBLIC_SENTRY_DSN"),
    ]);
    expect(build.warnings.join(" ")).not.toContain("secret@");
  });

  it("is silent with no monitoring settings at all", () => {
    expect(monitoringBuild({}).warnings).toEqual([]);
  });

  describe("without upload credentials", () => {
    const { sentryOptions, uploadsSourceMaps } = monitoringBuild({
      NEXT_PUBLIC_SENTRY_DSN: DSN,
      VERCEL_GIT_COMMIT_SHA: SHA,
    });

    it("generates, uploads and injects nothing", () => {
      expect(uploadsSourceMaps).toBe(false);
      expect(sentryOptions.sourcemaps).toEqual({
        upload: false,
        injectDebugIds: false,
      });
      expect(sentryOptions.release).toEqual({ name: SHA, create: false });
      expect(sentryOptions.authToken).toBeUndefined();
    });

    it("stays quiet", () => {
      expect(sentryOptions.silent).toBe(true);
    });
  });

  it.each([
    ["the token", { SENTRY_ORG: "ai-market", SENTRY_PROJECT: "web" }],
    ["the org", { SENTRY_AUTH_TOKEN: "t", SENTRY_PROJECT: "web" }],
    ["the project", { SENTRY_AUTH_TOKEN: "t", SENTRY_ORG: "ai-market" }],
    ["a blank project", { ...UPLOAD, SENTRY_PROJECT: " " }],
  ])("uploads nothing, and warns, without %s", (_label, env) => {
    const build = monitoringBuild(env);
    expect(build.uploadsSourceMaps).toBe(false);
    expect(build.sentryOptions.sourcemaps).toEqual({
      upload: false,
      injectDebugIds: false,
    });
    expect(build.warnings).toEqual([
      expect.stringContaining(
        "SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT",
      ),
    ]);
    expect(build.warnings.join(" ")).not.toContain("ai-market");
  });

  describe("with all three upload credentials", () => {
    const { sentryOptions, uploadsSourceMaps } = monitoringBuild({
      ...UPLOAD,
      NEXT_PUBLIC_SENTRY_DSN: DSN,
      VERCEL_ENV: "production",
      VERCEL_GIT_COMMIT_SHA: SHA,
    });

    it("uploads the source maps and deletes them after", () => {
      expect(uploadsSourceMaps).toBe(true);
      expect(sentryOptions.sourcemaps).toEqual({
        upload: true,
        injectDebugIds: true,
        delete: true,
      });
      expect(sentryOptions).toMatchObject({
        authToken: UPLOAD.SENTRY_AUTH_TOKEN,
        org: "ai-market",
        project: "web",
        silent: false,
      });
    });

    it("creates the release", () => {
      expect(sentryOptions.release).toEqual({ name: SHA, create: true });
    });

    it("doesn't block the deploy when the upload fails", () => {
      expect(() =>
        sentryOptions.errorHandler?.(new Error("401")),
      ).not.toThrow();
    });
  });

  it("never creates a release without a commit id", () => {
    expect(monitoringBuild(UPLOAD).sentryOptions.release).toEqual({
      name: undefined,
      create: false,
    });
  });

  it("keeps Sentry's telemetry, managed tunnel, route list and tracing out of every build", () => {
    for (const env of [{}, { ...UPLOAD, VERCEL_GIT_COMMIT_SHA: SHA }]) {
      const { buildProcessEnv, sentryOptions } = monitoringBuild(env);
      // The CLI that uploads has telemetry of its own.
      expect(buildProcessEnv).toEqual({ SENTRY_CLI_NO_TELEMETRY: "1" });
      expect(sentryOptions).toMatchObject({
        telemetry: false,
        tunnelRoute: false,
        routeManifestInjection: false,
        buildTimeInstrumentation: false,
        bundleSizeOptimizations: {
          excludeDebugStatements: true,
          excludeTracing: true,
        },
      });
    }
  });
});
