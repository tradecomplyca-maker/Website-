import { describe, expect, it } from "vitest";

import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  createNonce,
  PERMISSIONS_POLICY,
} from "@/server/security/headers";

/** Splits a policy into directive name → sources, failing on a repeated name. */
function directivesOf(policy: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const directive of policy.split(";")) {
    const [name, ...sources] = directive.trim().split(/\s+/);
    if (!name) continue;
    expect(directives.has(name), `repeated directive ${name}`).toBe(false);
    directives.set(name, sources);
  }
  return directives;
}

describe("createNonce", () => {
  it("returns 128 random bits as base64", () => {
    const nonce = createNonce();

    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(atob(nonce)).toHaveLength(16);
  });

  it("returns a different nonce every time", () => {
    const nonces = new Set(Array.from({ length: 1000 }, () => createNonce()));

    expect(nonces.size).toBe(1000);
  });
});

describe("buildContentSecurityPolicy in production", () => {
  const nonce = "c2VjdXJpdHktaGVhZGVycw==";
  const directives = directivesOf(
    buildContentSecurityPolicy({ nonce, isDevelopment: false }),
  );

  it("runs only scripts that carry the nonce or that they load", () => {
    expect(directives.get("script-src")).toEqual([
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
    ]);
  });

  it("allows stylesheets from this origin and style elements with the nonce", () => {
    expect(directives.get("style-src")).toEqual(["'self'", `'nonce-${nonce}'`]);
    expect(directives.get("style-src-attr")).toEqual(["'unsafe-inline'"]);
  });

  it("locks down everything else", () => {
    expect(directives.get("default-src")).toEqual(["'self'"]);
    expect(directives.get("img-src")).toEqual(["'self'", "blob:", "data:"]);
    expect(directives.get("font-src")).toEqual(["'self'"]);
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'none'"]);
    expect(directives.get("form-action")).toEqual(["'self'"]);
    expect(directives.get("frame-ancestors")).toEqual(["'none'"]);
    expect(directives.get("upgrade-insecure-requests")).toEqual([]);
  });

  it("never allows eval or inline script", () => {
    const sources = [...directives.values()].flat();

    expect(sources).not.toContain("'unsafe-eval'");
    expect(directives.get("script-src")).not.toContain("'unsafe-inline'");
    expect(directives.has("script-src-elem")).toBe(false);
    expect(directives.has("script-src-attr")).toBe(false);
  });
});

describe("buildContentSecurityPolicy in development", () => {
  const nonce = "ZGV2ZWxvcG1lbnQ=";
  const directives = directivesOf(
    buildContentSecurityPolicy({ nonce, isDevelopment: true }),
  );

  it("adds eval for React's debugging but keeps the nonce for scripts", () => {
    expect(directives.get("script-src")).toEqual([
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      "'unsafe-eval'",
    ]);
  });

  it("allows the dev overlay's inline styles", () => {
    expect(directives.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("doesn't upgrade requests, because local development is plain http", () => {
    expect(directives.has("upgrade-insecure-requests")).toBe(false);
  });
});

describe("buildContentSecurityPolicy input", () => {
  it.each([
    "",
    "abc def",
    "abc'; script-src *",
    "abc;",
    "nonce-with-dashes_and_underscores",
  ])("rejects a nonce that isn't base64: %j", (nonce) => {
    expect(() =>
      buildContentSecurityPolicy({ nonce, isDevelopment: false }),
    ).toThrow("base64");
  });
});

describe("buildSecurityHeaders", () => {
  it("sends every static security header in production", () => {
    expect(buildSecurityHeaders({ isDevelopment: false })).toEqual([
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains",
      },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ]);
  });

  it("leaves HSTS out in development, so localhost isn't pinned to HTTPS", () => {
    const keys = buildSecurityHeaders({ isDevelopment: true }).map(
      (header) => header.key,
    );

    expect(keys).not.toContain("Strict-Transport-Security");
    expect(keys).toEqual([
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Cross-Origin-Opener-Policy",
      "X-Frame-Options",
    ]);
  });

  it("switches off device and sensor features the site doesn't use", () => {
    const features = PERMISSIONS_POLICY.split(", ");

    for (const feature of [
      "camera",
      "microphone",
      "geolocation",
      "payment",
      "usb",
    ]) {
      expect(features).toContain(`${feature}=()`);
    }
    for (const entry of features) {
      expect(entry).toMatch(/^[a-z-]+=\(\)$/);
    }
  });

  it("leaves features that planned pages use at their defaults", () => {
    for (const feature of [
      "publickey-credentials-get",
      "publickey-credentials-create",
      "identity-credentials-get",
      "fullscreen",
      "clipboard-write",
    ]) {
      expect(PERMISSIONS_POLICY).not.toContain(`${feature}=`);
    }
  });
});
