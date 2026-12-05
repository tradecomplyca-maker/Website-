import { expect, test, type APIResponse, type Page } from "@playwright/test";

import en from "../../src/i18n/messages/en.json";

// The header scanner (P0-10, D-023). It checks the security headers and the
// Content Security Policy that the production build actually sends, written
// out here independently of src/server/security/headers.ts, so a header that
// goes missing or gets weaker fails CI. Loosening a check here is changing a
// security rule (CLAUDE.md): ask first.

const STATIC_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  "x-frame-options": "DENY",
};

// Features that must stay switched off. The policy may switch off more.
const DISABLED_FEATURES = [
  "camera",
  "microphone",
  "geolocation",
  "payment",
  "usb",
  "serial",
  "hid",
  "midi",
  "display-capture",
];

// Every page, checked in the browser for policy violations. A pull request
// that adds a page adds it here (.claude/rules/ui.md). /en-XA is the home
// page in the pseudo-locale, which test and preview builds serve (D-031).
const PAGES = ["/", "/en-XA", "/security/disclosure"];

// Locale redirects from src/proxy.ts (D-031): English has no prefix.
const LOCALE_REDIRECTS = ["/en", "/en/sell"];

const MISSING_PAGE = "/p0-10-header-scan-missing-page";

// Paths next to the ones src/proxy.ts skips. Next.js answers each with its
// HTML 404 page, scripts included, so each must get the policy: a matcher
// that skips more than build files and the image optimizer fails here.
const NEAR_SKIPPED_PATHS = [
  "/favicon.ico",
  "/_next/imagefoo",
  "/_next/image/anything",
  "/_next/staticfoo",
];

interface CspViolation {
  directive: string;
  blockedURI: string;
}

declare global {
  interface Window {
    cspViolations: CspViolation[];
    injectedHandlerRan?: boolean;
  }
}

function expectStaticHeaders(response: APIResponse, label: string): void {
  const headers = response.headers();
  for (const [name, value] of Object.entries(STATIC_HEADERS)) {
    expect(headers[name], `${name} on ${label}`).toBe(value);
  }

  const features = (headers["permissions-policy"] ?? "")
    .split(",")
    .map((entry) => entry.trim());
  for (const feature of DISABLED_FEATURES) {
    expect(features, `permissions-policy on ${label}`).toContain(
      `${feature}=()`,
    );
  }
  // A feature may be limited to listed origins, never opened to all of them.
  for (const feature of features) {
    expect(feature, `permissions-policy on ${label}`).not.toContain("*");
  }
}

/** Directive name → sources. A repeated directive fails: browsers ignore all but the first. */
function parsePolicy(policy: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const part of policy.split(";")) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (!name) continue;
    expect(directives.has(name.toLowerCase()), `repeated ${name}`).toBe(false);
    directives.set(name.toLowerCase(), sources);
  }
  return directives;
}

/** Checks a page's policy and returns its nonce. */
function expectStrictPolicy(response: APIResponse, label: string): string {
  const policies = response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === "content-security-policy");
  expect(
    policies,
    `one Content-Security-Policy header on ${label}`,
  ).toHaveLength(1);
  const directives = parsePolicy(policies[0]?.value ?? "");

  const scriptSources = directives.get("script-src") ?? [];
  const nonce = scriptSources
    .find((source) => /^'nonce-.+'$/.test(source))
    ?.slice("'nonce-".length, -1);
  if (nonce === undefined) {
    throw new Error(`script-src on ${label} has no nonce`);
  }
  // At least 128 random bits.
  expect(Buffer.from(nonce, "base64").length).toBeGreaterThanOrEqual(16);

  // Exact lists: any extra source, such as 'unsafe-inline' or a host, fails.
  expect(new Set(scriptSources), `script-src on ${label}`).toEqual(
    new Set(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]),
  );
  expect(new Set(directives.get("style-src")), `style-src on ${label}`).toEqual(
    new Set(["'self'", `'nonce-${nonce}'`]),
  );
  expect(directives.get("style-src-attr"), label).toEqual(["'unsafe-inline'"]);
  expect(directives.get("default-src"), label).toEqual(["'self'"]);
  expect(directives.get("object-src"), label).toEqual(["'none'"]);
  expect(directives.get("base-uri"), label).toEqual(["'none'"]);
  expect(directives.get("form-action"), label).toEqual(["'self'"]);
  expect(directives.get("frame-ancestors"), label).toEqual(["'none'"]);
  expect(directives.get("upgrade-insecure-requests"), label).toEqual([]);

  // These would replace script-src or style-src for elements or attributes.
  for (const name of ["script-src-elem", "script-src-attr", "style-src-elem"]) {
    expect(directives.has(name), `${name} on ${label}`).toBe(false);
  }
  // No directive may open up to any origin, any https site, or plain http.
  for (const [name, sources] of directives) {
    for (const source of sources) {
      expect(source, `${name} on ${label}`).not.toMatch(
        /^(\*|https?:$|http:\/\/|'unsafe-eval'|'unsafe-hashes'|'wasm-unsafe-eval')/,
      );
    }
  }
  return nonce;
}

/** Checks an HTML page: a strict policy, never cached, and every script carries the nonce. */
async function expectNoncedPage(
  response: APIResponse,
  label: string,
): Promise<void> {
  const nonce = expectStrictPolicy(response, label);

  // A cached page would hand every visitor the same nonce.
  expect(response.headers()["cache-control"], label).toContain("no-store");

  const scriptTags = (await response.text()).match(/<script\b[^>]*>/g);
  expect(scriptTags?.length, label).toBeGreaterThan(0);
  for (const tag of scriptTags ?? []) {
    expect(tag, label).toContain(`nonce="${nonce}"`);
  }
}

async function staticScriptUrl(response: APIResponse): Promise<string> {
  const src = (await response.text()).match(
    /<script[^>]+src="(\/_next\/static\/[^"]+\.js)"/,
  )?.[1];
  if (src === undefined) {
    throw new Error("the home page links no script from /_next/static");
  }
  return src;
}

/** Records every policy violation the page reports, from before its first byte. */
async function recordViolations(page: Page): Promise<string[]> {
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.cspViolations.push({
        directive: event.effectiveDirective,
        blockedURI: event.blockedURI,
      });
    });
  });
  // The console also reports policy errors that fire no event, such as an
  // unrecognized Permissions-Policy feature.
  const headerMessages: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Permissions-Policy/.test(message.text())) {
      headerMessages.push(message.text());
    }
  });
  return headerMessages;
}

function violationsOf(page: Page): Promise<CspViolation[]> {
  return page.evaluate(() => window.cspViolations);
}

async function waitForHydration(page: Page): Promise<void> {
  // Set by Next.js's own scripts: an inline one (__next_f) and the client
  // runtime (next). Neither runs if the policy blocks them.
  await page.waitForFunction(() => "__next_f" in window && "next" in window, {
    timeout: 10_000,
  });
}

test.describe("security headers", () => {
  test("every page, file and asset carries the static security headers", async ({
    request,
  }) => {
    const home = await request.get("/");
    expect(home.status()).toBe(200);
    expectStaticHeaders(home, "/");

    for (const path of [
      MISSING_PAGE,
      "/.well-known/security.txt",
      // The error monitoring tunnel (D-025); a GET gets 405.
      "/api/monitoring",
      await staticScriptUrl(home),
    ]) {
      expectStaticHeaders(await request.get(path), path);
    }
  });

  test("pages send a strict Content Security Policy and are never cached", async ({
    request,
  }) => {
    for (const [path, status] of [
      ...PAGES.map((page) => [page, 200] as const),
      [MISSING_PAGE, 404] as const,
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(status);
      await expectNoncedPage(response, path);
    }
  });

  test("HTML from paths next to the ones the proxy skips gets the policy too", async ({
    request,
  }) => {
    for (const path of NEAR_SKIPPED_PATHS) {
      const response = await request.get(path);
      // Only an HTML document runs scripts. A favicon added later answers
      // with an image, which needs no policy.
      const contentType = response.headers()["content-type"] ?? "";
      if (contentType.startsWith("text/html")) {
        await expectNoncedPage(response, path);
      }
    }
  });

  test("locale redirects carry the static headers and the strict policy", async ({
    request,
  }) => {
    for (const path of LOCALE_REDIRECTS) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expectStaticHeaders(response, path);
      expectStrictPolicy(response, path);
    }
  });

  test("every response gets a fresh nonce", async ({ request }) => {
    const nonces = new Set<string>();
    for (let attempt = 0; attempt < 3; attempt++) {
      nonces.add(expectStrictPolicy(await request.get("/"), "/"));
    }

    expect(nonces.size).toBe(3);
  });

  for (const path of PAGES) {
    test(`${path} runs under the policy without violations`, async ({
      page,
    }) => {
      const headerMessages = await recordViolations(page);

      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      // Checked at the load event first, so blocked scripts show up as the
      // violations they are rather than as a hydration timeout.
      expect(await violationsOf(page)).toEqual([]);
      await waitForHydration(page);

      expect(await violationsOf(page)).toEqual([]);
      expect(headerMessages).toEqual([]);
    });
  }

  test("the 404 page runs under the policy", async ({ page }) => {
    const headerMessages = await recordViolations(page);

    const response = await page.goto(MISSING_PAGE);
    expect(response?.status()).toBe(404);
    expect(await violationsOf(page)).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      en.NotFoundPage.title,
    );
    await waitForHydration(page);

    expect(await violationsOf(page)).toEqual([]);
    expect(headerMessages).toEqual([]);
  });

  // Two error pages Next.js sends as an empty shell the browser fills in
  // (D-032): a server error (from the failing page that only the local test
  // build has) and a path the locale layout refuses.
  for (const [path, status] of [
    ["/e2e/server-error", 500],
    ["/fr", 404],
  ] as const) {
    test(`the ${status} page at ${path} runs under the policy`, async ({
      page,
      request,
    }) => {
      test.skip(
        status === 500 && Boolean(process.env.PLAYWRIGHT_BASE_URL?.trim()),
        "the failing test page exists only in the local test build",
      );
      const direct = await request.get(path);
      expect(direct.status(), path).toBe(status);
      expectStaticHeaders(direct, path);
      await expectNoncedPage(direct, path);

      const headerMessages = await recordViolations(page);
      const response = await page.goto(path);
      expect(response?.status()).toBe(status);
      await waitForHydration(page);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      expect(await violationsOf(page)).toEqual([]);
      expect(headerMessages).toEqual([]);
    });
  }

  // React Aria adds a <style> element at runtime and takes its nonce from a
  // <meta name="csp-nonce"> tag that the root layout renders (D-027).
  test("pages hand the nonce to client libraries through a hidden csp-nonce meta tag", async ({
    page,
  }) => {
    await recordViolations(page);
    const response = await page.goto("/");
    const nonce = response
      ?.headers()
      ["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    await waitForHydration(page);

    const meta = page.locator('head meta[name="csp-nonce"]');
    await expect(meta).toHaveCount(1);
    // The browser keeps the value in the element's property and hides it
    // from the attribute, so CSS and markup injection can't read it.
    expect(await meta.evaluate((element) => element.nonce)).toBe(nonce);
    expect(await meta.getAttribute("nonce")).toBe("");
    expect(await meta.getAttribute("content")).toBeNull();

    // A style added the way React Aria adds it, with the meta tag's nonce,
    // applies; the same style without it is blocked.
    const applied = await page.evaluate(() => {
      const add = (nonce: string | undefined, value: string) => {
        const style = document.createElement("style");
        if (nonce) style.nonce = nonce;
        style.textContent = `body { --nonce-test: ${value}; }`;
        document.head.append(style);
        return getComputedStyle(document.body)
          .getPropertyValue("--nonce-test")
          .trim();
      };
      const metaNonce = document.querySelector<HTMLMetaElement>(
        'meta[name="csp-nonce"]',
      )?.nonce;
      return { withNonce: add(metaNonce, "a"), without: add(undefined, "b") };
    });
    expect(applied).toEqual({ withNonce: "a", without: "a" });
    await expect
      .poll(() => violationsOf(page))
      .toEqual([{ directive: "style-src-elem", blockedURI: "inline" }]);
  });

  test("the policy blocks an injected inline script", async ({ page }) => {
    await recordViolations(page);
    await page.goto("/");
    await waitForHydration(page);

    // The classic stored-XSS payload: an event handler in injected markup.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<img src="data:," alt="" onerror="window.injectedHandlerRan = true">',
      );
    });

    await expect
      .poll(() => violationsOf(page))
      .toContainEqual({ directive: "script-src-attr", blockedURI: "inline" });
    expect(
      await page.evaluate(() => window.injectedHandlerRan),
    ).toBeUndefined();
  });
});
