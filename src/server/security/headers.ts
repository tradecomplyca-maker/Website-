// Security response headers (P0-10, D-023). Pure functions, so `src/proxy.ts`,
// `next.config.ts` and the unit tests share one definition. The end-to-end
// header scanner (tests/e2e/security-headers.spec.ts) checks the result on
// the production build independently of this file.

export interface SecurityHeader {
  key: string;
  value: string;
}

// Base64, as `createNonce` produces it. Next.js only picks up a nonce made of
// these characters (CSP_NONCE_SOURCE_REGEX in Next's render code).
const NONCE_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

// 128 bits: the minimum the CSP specification recommends for a nonce.
const NONCE_BYTES = 16;

/** A fresh, unguessable nonce for one response's Content Security Policy. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return btoa(String.fromCharCode(...bytes));
}

export interface ContentSecurityPolicyOptions {
  nonce: string;
  /** `next dev`: React needs eval for its debugging, and the dev overlay injects styles without the nonce. */
  isDevelopment: boolean;
}

/**
 * The page Content Security Policy. Scripts run only with this response's
 * nonce, or when a script that has it loads them ('strict-dynamic'), so an
 * injected `<script>` or inline event handler never runs.
 *
 * Every origin a later task needs (Stripe, Turnstile, Sentry, PostHog, the
 * media domain) is added here with its reason; scripts from those origins
 * load through a script that carries the nonce, not through a host allowlist.
 */
export function buildContentSecurityPolicy({
  nonce,
  isDevelopment,
}: ContentSecurityPolicyOptions): string {
  if (!NONCE_PATTERN.test(nonce)) {
    throw new Error("The CSP nonce must be base64.");
  }
  const nonceSource = `'nonce-${nonce}'`;

  const directives: string[][] = [
    ["default-src", "'self'"],
    [
      "script-src",
      "'self'",
      nonceSource,
      "'strict-dynamic'",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    // <style> elements and stylesheets: same origin, and Next.js adds the
    // nonce to the ones it renders.
    ["style-src", "'self'", isDevelopment ? "'unsafe-inline'" : nonceSource],
    // style="" attributes can't carry a nonce, and React's `style` prop and
    // next/image (style="color:transparent") render them. They can't run
    // script, and img-src, font-src and default-src keep them from loading
    // anything from another origin.
    ["style-src-attr", "'unsafe-inline'"],
    ["img-src", "'self'", "blob:", "data:"],
    ["font-src", "'self'"],
    ["object-src", "'none'"],
    // Nothing uses <base>; 'none' stops an injected one from redirecting
    // relative script URLs.
    ["base-uri", "'none'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
    // Local development runs over plain http.
    ...(isDevelopment ? [] : [["upgrade-insecure-requests"]]),
  ];

  return directives.map((directive) => directive.join(" ")).join("; ");
}

// Features the site never uses are switched off for the page and every frame
// in it. Left at their defaults because planned features use them: autoplay,
// fullscreen and picture-in-picture (seller videos), clipboard (copy
// buttons), web-share, publickey-credentials (passkeys, P1-05) and
// identity-credentials-get (sign-in). Only names Chromium recognizes are
// listed: an unknown name logs a console error on every page. `payment` is
// opened for Stripe's wallet buttons by the checkout task if it uses them.
const DISABLED_FEATURES = [
  "accelerometer",
  "camera",
  "display-capture",
  "geolocation",
  "gyroscope",
  "hid",
  "idle-detection",
  "local-fonts",
  "magnetometer",
  "microphone",
  "midi",
  "otp-credentials",
  "payment",
  "screen-wake-lock",
  "serial",
  "usb",
  "window-management",
  "xr-spatial-tracking",
] as const;

export const PERMISSIONS_POLICY = DISABLED_FEATURES.map(
  (feature) => `${feature}=()`,
).join(", ");

// Two years, every subdomain. No `preload`: sending it already asks for the
// domain to go on the browsers' preload list, which takes months to undo,
// so adding it is an owner decision for once every subdomain is known to
// serve HTTPS (D-023).
const STRICT_TRANSPORT_SECURITY = "max-age=63072000; includeSubDomains";

/**
 * Headers that are the same on every response, set in `next.config.ts`.
 * The Content Security Policy is not among them: it carries a per-request
 * nonce, so `src/proxy.ts` sets it.
 */
export function buildSecurityHeaders({
  isDevelopment,
}: {
  isDevelopment: boolean;
}): SecurityHeader[] {
  return [
    // Not in development: over `next dev --experimental-https` it would pin
    // localhost to HTTPS for two years in the developer's browser.
    ...(isDevelopment
      ? []
      : [
          {
            key: "Strict-Transport-Security",
            value: STRICT_TRANSPORT_SECURITY,
          },
        ]),
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    // A page this site opens in another window, or that opens this site,
    // can't reach it through window.opener. A sign-in or payment popup that
    // needs the opener would need `same-origin-allow-popups`.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // For browsers that predate CSP's frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
  ];
}
