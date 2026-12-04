import { headers } from "next/headers";

// The request's Content Security Policy nonce, for Server Components that
// must hand it to code the proxy's policy would otherwise block (D-023,
// D-027). src/proxy.ts puts the policy on the request; this reads it back.

/** The nonce in a policy's `'nonce-…'` source, or undefined if it has none. */
export function nonceFromPolicy(policy: string | null): string | undefined {
  return policy?.match(/'nonce-([A-Za-z0-9+/_=-]+)'/)?.[1];
}

/** This request's nonce. Reading it makes the page render per request, as every page already does. */
export async function requestNonce(): Promise<string | undefined> {
  return nonceFromPolicy((await headers()).get("content-security-policy"));
}
