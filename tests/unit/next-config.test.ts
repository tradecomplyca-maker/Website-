import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../next.config";

describe("next.config", () => {
  it("does not send an X-Powered-By header", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it.each([
    "https://ai-market.test/",
    "https://ai-market.test/sell/listings",
    "https://ai-market.test/api/v1/listings",
    "https://ai-market.test/_next/static/chunks/main.js",
    "https://ai-market.test/.well-known/security.txt",
  ])("sends the static security headers on %s", async (url) => {
    const response = await unstable_getResponseFromNextConfig({
      url,
      nextConfig,
    });

    expect(response.headers.get("strict-transport-security")).toBe(
      "max-age=63072000; includeSubDomains",
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response.headers.get("permissions-policy")).toContain("camera=()");
    expect(response.headers.get("cross-origin-opener-policy")).toBe(
      "same-origin",
    );
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });

  it("leaves the Content Security Policy to the proxy, which adds a per-request nonce", async () => {
    const response = await unstable_getResponseFromNextConfig({
      url: "https://ai-market.test/",
      nextConfig,
    });

    expect(response.headers.get("content-security-policy")).toBeNull();
  });

  it("runs every stylesheet through Tailwind's Turbopack loader", () => {
    expect(nextConfig.turbopack?.rules?.["*.css"]).toEqual({
      loaders: ["@tailwindcss/turbopack"],
      as: "*.css",
    });
  });

  describe("dev-only pages", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    it("are not pages in a production build", () => {
      expect(nextConfig.pageExtensions).toEqual(["tsx", "ts"]);
    });

    it("are pages under next dev", async () => {
      vi.stubEnv("NODE_ENV", "development");
      vi.resetModules();
      const { default: developmentConfig } = await import("../../next.config");

      expect(developmentConfig.pageExtensions).toEqual([
        "dev.tsx",
        "tsx",
        "ts",
      ]);
    });
  });

  describe("error monitoring (D-025)", () => {
    const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    async function configWith(env: Record<string, string>) {
      for (const name of [
        "VERCEL_ENV",
        "VERCEL_GIT_COMMIT_SHA",
        "GITHUB_SHA",
        "SENTRY_AUTH_TOKEN",
        "SENTRY_ORG",
        "SENTRY_PROJECT",
      ]) {
        vi.stubEnv(name, env[name] ?? "");
      }
      vi.resetModules();
      const { default: config } = await import("../../next.config");
      return config;
    }

    it("writes the same environment and release into browser and server code", async () => {
      const config = await configWith({
        VERCEL_ENV: "preview",
        VERCEL_GIT_COMMIT_SHA: SHA,
      });

      expect(config.env).toMatchObject({
        MONITORING_ENVIRONMENT: "preview",
        MONITORING_RELEASE: SHA,
      });
    });

    it("makes no browser source maps without upload credentials", async () => {
      const config = await configWith({ VERCEL_GIT_COMMIT_SHA: SHA });

      expect(config.productionBrowserSourceMaps).toBeFalsy();
    });

    it("adds no rewrites, so Sentry's managed tunnel stays out", async () => {
      const config = await configWith({ VERCEL_ENV: "production" });

      expect(config.rewrites).toBeUndefined();
    });

    it("writes no trace meta tags into pages", async () => {
      const config = await configWith({
        VERCEL_ENV: "production",
        VERCEL_GIT_COMMIT_SHA: SHA,
      });

      expect(config.experimental?.clientTraceMetadata).toBeUndefined();
    });

    it("turns the Sentry CLI's telemetry off for the build, whatever the environment says", async () => {
      vi.stubEnv("SENTRY_CLI_NO_TELEMETRY", "0");
      await configWith({
        SENTRY_AUTH_TOKEN: "sntrys_test_only_not_a_real_token",
        SENTRY_ORG: "ai-market",
        SENTRY_PROJECT: "web",
      });

      expect(process.env.SENTRY_CLI_NO_TELEMETRY).toBe("1");
    });
  });

  describe("translations (D-031)", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    async function configWith(env: { VERCEL_ENV?: string; NODE_ENV?: string }) {
      vi.stubEnv("VERCEL_ENV", env.VERCEL_ENV ?? "");
      vi.stubEnv("NODE_ENV", env.NODE_ENV ?? "production");
      vi.resetModules();
      const { default: config } = await import("../../next.config");
      return config;
    }

    it("never writes the pseudo-locale into a production build", async () => {
      for (const env of [
        { VERCEL_ENV: "production" },
        { VERCEL_ENV: "production", NODE_ENV: "development" },
        {},
      ]) {
        const config = await configWith(env);
        expect(config.env?.I18N_PSEUDO_LOCALE, JSON.stringify(env)).toBe("");
      }
    });

    it("writes it into preview and development builds", async () => {
      for (const env of [
        { VERCEL_ENV: "preview" },
        { VERCEL_ENV: "development" },
        { NODE_ENV: "development" },
      ]) {
        const config = await configWith(env);
        expect(config.env?.I18N_PSEUDO_LOCALE, JSON.stringify(env)).toBe("1");
      }
    });

    it("points next-intl at the request config and keeps the stylesheet loader", async () => {
      const config = await configWith({ VERCEL_ENV: "production" });

      expect(config.turbopack?.resolveAlias?.["next-intl/config"]).toBe(
        "./src/i18n/request.ts",
      );
      expect(config.turbopack?.rules?.["*.css"]).toEqual({
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      });
    });
  });
});
