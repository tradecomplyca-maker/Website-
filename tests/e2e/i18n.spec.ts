import { expect, test, type ConsoleMessage } from "@playwright/test";

import en from "../../src/i18n/messages/en.json";
import { PSEUDO_LOCALE, pseudoLocalize } from "../../src/lib/pseudo-locale";
import { pseudoLocalePath, untranslatedText } from "./support/pseudo-locale";

// Translations and locale routing (P0-13, D-031) on the production build.
// Playwright builds it with VERCEL_ENV=preview, so it serves the en-XA
// pseudo-locale as a Vercel preview does; the unit tests prove a production
// build leaves it out.

// Browsers ask for /favicon.ico on their own; there is no icon yet (as in
// home.spec.ts).
function isMissingFaviconRequest(message: ConsoleMessage): boolean {
  return message.location().url.endsWith("/favicon.ico");
}

test("serves English at / without a redirect or a prefix", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  expect(response?.request().redirectedFrom()).toBeNull();
  expect(new URL(page.url()).pathname).toBe("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page).toHaveTitle(en.Metadata.title);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    en.HomePage.title,
  );
});

for (const [path, target] of [
  ["/en", "/"],
  ["/en/sell?ref=home", "/sell?ref=home"],
] as const) {
  test(`redirects ${path} to ${target}, so English has one address`, async ({
    request,
  }) => {
    const response = await request.get(path, { maxRedirects: 0 });

    expect(response.status()).toBe(307);
    expect(new URL(response.headers().location ?? "", "http://x").href).toBe(
      new URL(target, "http://x").href,
    );
  });
}

test("renders the pseudo-locale from en.json, with nothing left untranslated", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !isMissingFaviconRequest(message)) {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto(pseudoLocalePath("/"));

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", PSEUDO_LOCALE);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page).toHaveTitle(pseudoLocalize(en.Metadata.title));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    pseudoLocalize(en.Metadata.description),
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    pseudoLocalize(en.HomePage.title),
  );
  expect(await untranslatedText(page)).toEqual([]);
  // Hydration in the pseudo-locale works too.
  await page.waitForFunction(() => "next" in window);
  expect(errors).toEqual([]);
});

test("finds English text left in a pseudo-locale page", async ({ page }) => {
  await page.goto(pseudoLocalePath("/"));
  await page.evaluate(() => {
    const note = document.createElement("p");
    note.textContent = "Hard-coded note";
    const icon = document.createElement("span");
    icon.setAttribute("aria-label", "Close");
    const code = document.createElement("code");
    code.setAttribute("translate", "no");
    code.textContent = "npm install";
    document.body.append(note, icon, code);
  });

  expect(await untranslatedText(page)).toEqual(
    expect.arrayContaining([
      expect.stringContaining("Hard-coded note"),
      "Close",
    ]),
  );
  expect((await untranslatedText(page)).join(" ")).not.toContain("npm");
});

test("keeps the locale to the address: no cookie, no language guessing", async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: "ar-EG" });
  const page = await context.newPage();

  const pseudo = await page.goto(pseudoLocalePath("/"));
  expect(pseudo?.headers()["set-cookie"]).toBeUndefined();
  expect(pseudo?.headers().link ?? "").not.toContain("hreflang");

  // The pseudo-locale visit doesn't stick, and Arabic isn't guessed.
  const home = await page.goto("/");
  expect(home?.request().redirectedFrom()).toBeNull();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await context.cookies()).toEqual([]);
  await context.close();
});

for (const path of ["/fr", "/de/sell", "/xx-YY/sell"]) {
  test(`answers 404 for the unknown locale or page ${path}`, async ({
    request,
  }) => {
    const response = await request.get(path, { maxRedirects: 0 });

    expect(response.status()).toBe(404);
  });
}

test("leaves routes outside the locale segment alone", async ({ request }) => {
  const securityTxt = await request.get("/.well-known/security.txt", {
    maxRedirects: 0,
  });
  // A deployment without SECURITY_TXT_CONTACT serves the route's own 404
  // (as in security-txt.spec.ts); the local test server always has it.
  const securityTxtUnset =
    Boolean(process.env.PLAYWRIGHT_BASE_URL?.trim()) &&
    securityTxt.status() === 404;
  if (securityTxtUnset) {
    expect(securityTxt.headers().location).toBeUndefined();
  } else {
    expect(securityTxt.status()).toBe(200);
    expect(securityTxt.headers()["content-type"]).toContain("text/plain");
  }

  // The error monitoring tunnel answers only POST (D-025).
  const tunnel = await request.get("/api/monitoring", { maxRedirects: 0 });
  expect(tunnel.status()).toBe(405);
  expect(tunnel.headers().location).toBeUndefined();

  // Not rewritten to a locale page either: a locale-looking path under
  // /api stays a missing API path.
  const underApi = await request.get("/api/en-XA", { maxRedirects: 0 });
  expect(underApi.status()).toBe(404);
});
