import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isLocaleRoutedPath } from "@/i18n/routing";
import { config, proxy } from "@/proxy";

function nonceOf(policy: string | null): string | undefined {
  return policy?.match(/'nonce-([^']+)'/)?.[1];
}

describe("proxy", () => {
  it("sets a Content Security Policy with a nonce on the response", () => {
    const response = proxy(new NextRequest("https://ai-market.test/"));
    const policy = response.headers.get("content-security-policy");

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("'strict-dynamic'");
    expect(nonceOf(policy)).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });

  // NextResponse.next({ request: { headers } }) hands overridden request
  // headers to the renderer as x-middleware-request-* headers.
  it("passes the same policy on to the renderer, which reads the nonce from it", () => {
    const response = proxy(new NextRequest("https://ai-market.test/"));

    expect(response.headers.get("x-middleware-override-headers")).toContain(
      "content-security-policy",
    );
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toBe(response.headers.get("content-security-policy"));
  });

  it("replaces a policy the client sent, so a caller can't choose the nonce", () => {
    const request = new NextRequest("https://ai-market.test/", {
      headers: { "content-security-policy": "script-src 'nonce-chosen'" },
    });
    const response = proxy(request);

    expect(
      nonceOf(
        response.headers.get("x-middleware-request-content-security-policy"),
      ),
    ).not.toBe("chosen");
  });

  it("makes a new nonce for every request", () => {
    const nonces = new Set(
      Array.from({ length: 50 }, () =>
        nonceOf(
          proxy(new NextRequest("https://ai-market.test/")).headers.get(
            "content-security-policy",
          ),
        ),
      ),
    );

    expect(nonces.size).toBe(50);
  });

  it("passes paths outside the locale routes through unchanged", () => {
    for (const path of [
      "/api/v1/listings",
      "/api/monitoring",
      "/.well-known/security.txt",
      "/dev/ui",
      "/_next/imagefoo",
      "/favicon.ico",
    ]) {
      const response = proxy(new NextRequest(`https://ai-market.test${path}`));

      expect(response.status, path).toBe(200);
      expect(response.headers.get("x-middleware-next"), path).toBe("1");
      expect(response.headers.get("location"), path).toBeNull();
      expect(response.headers.get("x-middleware-rewrite"), path).toBeNull();
      expect(response.headers.get("content-security-policy"), path).toContain(
        "'strict-dynamic'",
      );
    }
  });

  it("drops a locale header the client sent on paths outside the locale routes", () => {
    const request = new NextRequest("https://ai-market.test/dev/ui", {
      headers: { "x-next-intl-locale": "ar" },
    });
    const response = proxy(request);

    expect(response.headers.get("x-middleware-override-headers")).not.toContain(
      "x-next-intl-locale",
    );
    expect(
      response.headers.get("x-middleware-request-x-next-intl-locale"),
    ).toBeNull();
  });
});

describe("proxy locale routing (D-031)", () => {
  it.each([
    ["/", "/en"],
    ["/sell", "/en/sell"],
    ["/l/some-listing?ref=home", "/en/l/some-listing?ref=home"],
  ])("serves English at %s without a prefix, from %s inside", (path, inner) => {
    const response = proxy(new NextRequest(`https://ai-market.test${path}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      `https://ai-market.test${inner}`,
    );
    expect(
      response.headers.get("x-middleware-request-x-next-intl-locale"),
    ).toBe("en");
  });

  it("hands the rendered page the same policy as the response", () => {
    const response = proxy(new NextRequest("https://ai-market.test/sell"));

    expect(response.headers.get("x-middleware-override-headers")).toContain(
      "content-security-policy",
    );
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toBe(response.headers.get("content-security-policy"));
    expect(nonceOf(response.headers.get("content-security-policy"))).toMatch(
      /^[A-Za-z0-9+/]{22}==$/,
    );
  });

  it.each([
    ["/en", "/"],
    ["/en/sell?ref=home", "/sell?ref=home"],
  ])(
    "redirects %s to %s, so English has one address, with the policy on the redirect",
    (path, target) => {
      const response = proxy(new NextRequest(`https://ai-market.test${path}`));

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        `https://ai-market.test${target}`,
      );
      const policy = response.headers.get("content-security-policy");
      expect(policy).toContain("default-src 'self'");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(nonceOf(policy)).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    },
  );

  it("treats an unknown locale as a page path, which is then a 404", () => {
    const response = proxy(new NextRequest("https://ai-market.test/fr/sell"));

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://ai-market.test/en/fr/sell",
    );
  });

  it("ignores the browser's languages and a client's locale header", () => {
    const request = new NextRequest("https://ai-market.test/sell", {
      headers: {
        "accept-language": "ar,de;q=0.9",
        cookie: "NEXT_LOCALE=en-XA",
        "x-next-intl-locale": "en-XA",
      },
    });
    const response = proxy(request);

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://ai-market.test/en/sell",
    );
    expect(
      response.headers.get("x-middleware-request-x-next-intl-locale"),
    ).toBe("en");
  });

  it("sets no locale cookie and no Link header listing other locales", () => {
    const response = proxy(new NextRequest("https://ai-market.test/sell"));

    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("link")).toBeNull();
  });

  it("doesn't route the pseudo-locale where the build leaves it out", () => {
    const response = proxy(new NextRequest("https://ai-market.test/en-XA"));

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://ai-market.test/en/en-XA",
    );
  });

  describe("in a build that serves the pseudo-locale", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    async function pseudoLocaleProxy() {
      vi.stubEnv("I18N_PSEUDO_LOCALE", "1");
      vi.resetModules();
      return (await import("@/proxy")).proxy;
    }

    it("serves /en-XA pages under their own prefix, with the policy", async () => {
      const pseudoProxy = await pseudoLocaleProxy();
      const response = pseudoProxy(
        new NextRequest("https://ai-market.test/en-XA/sell"),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(
        response.headers.get("x-middleware-request-x-next-intl-locale"),
      ).toBe("en-XA");
      expect(
        response.headers.get("x-middleware-request-content-security-policy"),
      ).toBe(response.headers.get("content-security-policy"));
      expect(response.headers.get("set-cookie")).toBeNull();
      expect(response.headers.get("link")).toBeNull();
    });

    it("still serves English at / with no prefix", async () => {
      const pseudoProxy = await pseudoLocaleProxy();
      const response = pseudoProxy(new NextRequest("https://ai-market.test/"));

      expect(response.headers.get("x-middleware-rewrite")).toBe(
        "https://ai-market.test/en",
      );
    });
  });
});

describe("isLocaleRoutedPath", () => {
  it.each([
    "/",
    "/sell",
    "/en-XA",
    "/en-XA/library",
    "/l/some-listing",
    "/apis",
    "/developers",
    "/well-known",
  ])("routes the page path %s by locale", (path) => {
    expect(isLocaleRoutedPath(path)).toBe(true);
  });

  it.each([
    "/api",
    "/api/v1/listings",
    "/.well-known/security.txt",
    "/dev",
    "/dev/ui",
    "/_next/data/build/index.json",
    "/_next/imagefoo",
    "/favicon.ico",
    "/robots.txt",
    "/sitemap.xml",
  ])("leaves %s alone", (path) => {
    expect(isLocaleRoutedPath(path)).toBe(false);
  });
});

describe("proxy matcher", () => {
  it.each([
    "/",
    "/sell/listings",
    "/l/some-listing?ref=home",
    "/api/v1/listings",
    "/.well-known/security.txt",
    // Each of these renders the HTML 404 page, so it needs the policy.
    "/favicon.ico",
    "/_next/imagefoo",
    "/_next/images",
    "/_next/image/anything",
    "/_next/staticfoo",
  ])("runs for %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each([
    "/_next/static/chunks/main.js",
    "/_next/static/css/app.css",
    "/_next/image",
    "/_next/image?url=%2Fimage.png&w=640&q=75",
  ])("skips the build file or image optimizer request %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it("runs for prefetch requests too, which render the same pages", () => {
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "/sell",
        headers: { "next-router-prefetch": "1" },
      }),
    ).toBe(true);
  });
});
