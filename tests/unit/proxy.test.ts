import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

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

  it("lets the request through unchanged", () => {
    const response = proxy(new NextRequest("https://ai-market.test/sell"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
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
