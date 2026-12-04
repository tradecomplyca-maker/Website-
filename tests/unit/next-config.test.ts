import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";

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
});
