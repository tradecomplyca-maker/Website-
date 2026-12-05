import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

import {
  THEMES,
  readColorTokens,
  type Theme,
} from "../../src/lib/design-tokens";

// Design tokens and themes on the production build (P0-11, D-024). Expected
// colors come from src/styles/globals.css itself, so this checks what the
// browser renders against the one source of the values.

const colors = readColorTokens(
  readFileSync(path.resolve(__dirname, "../../src/styles/globals.css"), "utf8"),
);

/** A color token's value in a theme, as getComputedStyle reports it. */
function computed(name: string, theme: Theme): string {
  const hex = colors.find((color) => color.name === name)?.[theme];
  if (hex === undefined) throw new Error(`${name} is not a color token`);
  const [red, green, blue] = [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  );
  return `rgb(${red}, ${green}, ${blue})`;
}

function themeColors(theme: Theme) {
  return {
    background: computed("--color-canvas", theme),
    text: computed("--color-fg", theme),
  };
}

async function renderedColors(page: Page, selector = "body") {
  return page.locator(selector).evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, text: style.color };
  });
}

// Browsers request /favicon.ico on their own while the app has no icon
// (tests/e2e/home.spec.ts has the same exception).
function isMissingFaviconRequest(message: ConsoleMessage): boolean {
  return message.location().url.endsWith("/favicon.ico");
}

function recordConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !isMissingFaviconRequest(message)) {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.describe("design tokens", () => {
  for (const theme of THEMES) {
    test(`the home page uses the ${theme} tokens when the system prefers ${theme}`, async ({
      page,
    }) => {
      const errors = recordConsoleErrors(page);
      await page.emulateMedia({ colorScheme: theme });

      const response = await page.goto("/");

      expect(response?.status()).toBe(200);
      expect(await renderedColors(page)).toEqual(themeColors(theme));
      // The heading takes its size from the type scale (32 px).
      await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
        "font-size",
        "32px",
      );
      expect(errors).toEqual([]);
    });
  }

  test("data-theme on <html> overrides the system preference", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await page.locator("html").evaluate((html) => {
      html.dataset.theme = "dark";
    });
    expect(await renderedColors(page)).toEqual(themeColors("dark"));

    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator("html").evaluate((html) => {
      html.dataset.theme = "light";
    });
    expect(await renderedColors(page)).toEqual(themeColors("light"));
  });

  test("an element inside the page can flip the theme", async ({ page }) => {
    // The /dev/ui gallery shows both themes side by side this way, and the
    // UI primitives (P0-12) are checked in both.
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await page.locator("main").evaluate((main) => {
      main.insertAdjacentHTML(
        "beforeend",
        '<div id="dark-panel" data-theme="dark"><p id="light-panel" data-theme="light">Light</p></div>',
      );
    });

    expect(await renderedColors(page, "#dark-panel")).toEqual(
      themeColors("dark"),
    );
    expect(await renderedColors(page, "#light-panel")).toEqual(
      themeColors("light"),
    );
  });

  test("fonts are self-hosted and nothing loads from another origin", async ({
    page,
  }) => {
    const requests: URL[] = [];
    page.on("request", (request) => requests.push(new URL(request.url())));

    await page.goto("/");
    const loadedFamilies = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((font) => font.status === "loaded")
        .map((font) => font.family.replace(/^["']|["']$/g, ""));
    });
    const bodyFamily = await page
      .locator("body")
      .evaluate((body) =>
        (getComputedStyle(body).fontFamily.split(",")[0] ?? "")
          .trim()
          .replace(/^["']|["']$/g, ""),
      );

    // Body text is set in the self-hosted sans font, not a fallback.
    expect(loadedFamilies).toContain(bodyFamily);
    const origin = new URL(page.url()).origin;
    const fonts = requests.filter((url) => url.pathname.endsWith(".woff2"));
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) {
      // Vercel builds serve them from /_next/static/immutable/media/.
      expect(font.pathname).toMatch(/^\/_next\/static\/(immutable\/)?media\//);
    }
    expect(
      requests
        .filter((url) => url.protocol.startsWith("http"))
        .filter((url) => url.origin !== origin)
        .map(String),
    ).toEqual([]);
  });

  test("the served stylesheets use logical properties and the z-index scale only", async ({
    request,
  }) => {
    // Every class in src/ is compiled into these files, so a component that
    // uses a physical utility such as `ml-4` or `left-0`, or `z-10` instead
    // of `z-dropdown`, fails here.
    const html = await (await request.get("/")).text();
    const stylesheets = [
      ...html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g),
    ].map(([, href]) => href ?? "");
    expect(stylesheets.length).toBeGreaterThan(0);

    for (const href of stylesheets) {
      const css = await (await request.get(href)).text();
      expect(
        css.match(
          /(?<![\w-])(?:(?:margin|padding|border|scroll-margin|scroll-padding)-(?:left|right)\b|border-(?:top|bottom)-(?:left|right)-radius|(?:left|right)\s*:|(?:text-align|float|clear)\s*:\s*(?:left|right)\b)/g,
        ),
        href,
      ).toBeNull();
      for (const [, value] of css.matchAll(
        /(?<![\w-])z-index\s*:\s*([^;}]+)/g,
      )) {
        expect(value?.trim(), href).toMatch(/^var\(--z-index-[a-z]+\)$/);
      }
    }
  });

  test("the /dev/ui gallery is not part of the production build", async ({
    request,
  }) => {
    const response = await request.get("/dev/ui");

    expect(response.status()).toBe(404);
  });
});
