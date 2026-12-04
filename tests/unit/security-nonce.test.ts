import { describe, expect, it } from "vitest";

import {
  buildContentSecurityPolicy,
  createNonce,
} from "@/server/security/headers";
import { nonceFromPolicy } from "@/server/security/nonce";

// The root layout hands the request's nonce to React Aria through a
// <meta name="csp-nonce"> tag (D-027); this is how it reads the nonce back
// from the policy src/proxy.ts puts on the request.

describe("nonceFromPolicy", () => {
  it("reads the nonce from the policy the proxy builds", () => {
    const nonce = createNonce();
    for (const isDevelopment of [false, true]) {
      expect(
        nonceFromPolicy(buildContentSecurityPolicy({ nonce, isDevelopment })),
      ).toBe(nonce);
    }
  });

  it("finds nothing in a missing policy or one without a nonce", () => {
    expect(nonceFromPolicy(null)).toBeUndefined();
    expect(nonceFromPolicy("default-src 'self'")).toBeUndefined();
    expect(nonceFromPolicy("script-src 'nonce-'")).toBeUndefined();
  });

  it("never returns quotes or other characters that could break out of an attribute", () => {
    expect(nonceFromPolicy(`script-src 'nonce-abc"onload=x'`)).toBeUndefined();
    expect(nonceFromPolicy("script-src 'nonce-abc def'")).toBeUndefined();
  });
});
