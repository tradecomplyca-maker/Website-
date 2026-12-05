import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

import en from "../../src/i18n/messages/en.json";
import { THEMES } from "../../src/lib/design-tokens";
import { PSEUDO_LOCALE, pseudoLocalize } from "../../src/lib/pseudo-locale";
import { expectLayoutSafe } from "./support/layout";
import { pseudoLocalePath, untranslatedText } from "./support/pseudo-locale";
import { captureScreenshot } from "./support/screenshots";
import { RESPONSIVE_TAG } from "./support/viewports";

// Every page's frame (P0-14, D-032) on the production build: the skip link,
// the cookie banner, the header and the footer; the 404 and 500 pages in
// that frame; the cookie choice, saved in a first-party cookie and read on
// every request; and the theme picker.

/** The WCAG A and AA rules axe checks, as in tests/dev-ui/gallery.spec.ts. */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** A path no page answers. */
const MISSING_PAGE = "/p0-14-missing-page";

/** A test-only page that fails on the server (src/app/[locale]/e2e/server-error). */
const FAILING_PAGE = "/e2e/server-error";

/** What the failing page throws; it must never reach the visitor. */
const SECRET_DETAIL = "secret detail";

/** The label React Aria gives a dialog's hidden Dismiss button in English. */
const REACT_ARIA_DISMISS_LABEL = "Dismiss";

// Set when the suite runs against a deployment, such as a Vercel preview,
// which never has the test-only failing page.
const testsDeployment = Boolean(process.env.PLAYWRIGHT_BASE_URL?.trim());
const FAILING_PAGE_SKIP_REASON =
  "the failing test page exists only in the local test build";

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const violations = results.violations.map(
    ({ id, help, nodes }) =>
      `${id}: ${help}\n${nodes
        .map(
          (node) =>
            `  ${node.target.join(" ")}\n    ${node.failureSummary ?? ""}`,
        )
        .join("\n")}`,
  );
  expect(violations, violations.join("\n\n")).toEqual([]);
}

/** Resolves once React has hydrated the page, so presses reach React Aria. */
async function waitForHydration(page: Page): Promise<void> {
  // React Aria adds this style in an effect, once the buttons have hydrated.
  await expect(page.locator("style#react-aria-pressable-style")).toBeAttached();
}

function banner(page: Page): Locator {
  return page.getByRole("region", { name: en.Consent.bannerLabel });
}

function settingsDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: en.Consent.settingsTitle });
}

function analyticsCheckbox(page: Page): Locator {
  return settingsDialog(page).getByRole("checkbox", {
    name: en.Consent.analyticsLabel,
  });
}

async function openSettingsFromFooter(page: Page): Promise<void> {
  await page
    .getByRole("contentinfo")
    .getByRole("button", { name: en.Consent.settingsButton })
    .click();
  await expect(settingsDialog(page)).toBeVisible();
}

/** The consent cookie, once it is set. */
async function consentCookie(context: BrowserContext) {
  const cookie = (await context.cookies()).find(
    (candidate) => candidate.name === "consent",
  );
  if (cookie === undefined) throw new Error("no consent cookie");
  return cookie;
}

/** Unix seconds now, as the consent cookie stores them. */
function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

test.describe("the frame of every page", { tag: RESPONSIVE_TAG }, () => {
  for (const theme of THEMES) {
    test(`home, with the cookie banner, passes axe and the layout check in the ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/");
      await expect(banner(page)).toBeVisible();
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
      await waitForHydration(page);

      await expectLayoutSafe(page);
      await expectNoAxeViolations(page);
    });

    test(`the cookie settings dialog passes axe and the layout check in the ${theme} theme`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/");
      await waitForHydration(page);
      await banner(page)
        .getByRole("button", { name: en.Consent.customize })
        .click();
      await expect(settingsDialog(page)).toBeVisible();

      try {
        await expectLayoutSafe(page);
        await expectNoAxeViolations(page);
      } finally {
        await captureScreenshot(page, testInfo, "/cookie-settings", theme);
      }
    });

    test(`a 404 page keeps the frame, passes axe and the layout check in the ${theme} theme`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme });
      const response = await page.goto(MISSING_PAGE);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        en.NotFoundPage.title,
      );
      await expect(page.getByRole("banner")).toBeVisible();
      await waitForHydration(page);

      try {
        await expectLayoutSafe(page);
        await expectNoAxeViolations(page);
      } finally {
        await captureScreenshot(page, testInfo, "/not-found", theme);
      }
    });

    test(`the 500 page keeps the frame, passes axe and the layout check in the ${theme} theme`, async ({
      page,
    }, testInfo) => {
      test.skip(testsDeployment, FAILING_PAGE_SKIP_REASON);
      await page.emulateMedia({ colorScheme: theme });
      const response = await page.goto(FAILING_PAGE);
      expect(response?.status()).toBe(500);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        en.ErrorPage.title,
      );
      await expect(page.getByRole("banner")).toBeVisible();
      await waitForHydration(page);

      try {
        await expectLayoutSafe(page);
        await expectNoAxeViolations(page);
      } finally {
        await captureScreenshot(page, testInfo, "/server-error", theme);
      }
    });
  }

  for (const path of ["/", MISSING_PAGE]) {
    test(`${path} fits the screen in the pseudo-locale, with the banner and the frame`, async ({
      page,
    }) => {
      await page.goto(pseudoLocalePath(path));
      await expect(page.locator("html")).toHaveAttribute("lang", PSEUDO_LOCALE);
      await expect(
        page.getByRole("region", {
          name: pseudoLocalize(en.Consent.bannerLabel),
        }),
      ).toBeVisible();
      await waitForHydration(page);

      expect(await untranslatedText(page)).toEqual([]);
      await expectLayoutSafe(page);
    });
  }

  test("the cookie settings dialog fits the screen in the pseudo-locale", async ({
    page,
  }) => {
    await page.goto(pseudoLocalePath("/"));
    await waitForHydration(page);
    await page
      .getByRole("button", { name: pseudoLocalize(en.Consent.customize) })
      .click();
    await expect(
      page.getByRole("dialog", {
        name: pseudoLocalize(en.Consent.settingsTitle),
      }),
    ).toBeVisible();

    // React Aria's own hidden Dismiss button for screen readers takes its
    // label from React Aria's translations, which cover real locales but
    // not the pseudo-locale (D-032).
    expect(
      (await untranslatedText(page)).filter(
        (text) => text !== REACT_ARIA_DISMISS_LABEL,
      ),
    ).toEqual([]);
    await expectLayoutSafe(page);
  });
});

test.describe("keyboard", () => {
  test("the skip link comes first, shows on focus and moves focus to the main content", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForHydration(page);

    const skipLink = page.getByRole("link", {
      name: en.SiteHeader.skipToContent,
    });
    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();
    const box = await skipLink.boundingBox();
    expect(box?.width).toBeGreaterThan(24);
    expect(box?.height).toBeGreaterThan(16);

    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    // The next Tab goes on from the main content, past the banner and header.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("banner").getByRole("link")).not.toBeFocused();
    await expect(banner(page).getByRole("button").first()).not.toBeFocused();
  });

  test("Tab reaches every control in order, each with a visible focus ring, and the banner traps nothing", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForHydration(page);

    const expected = [
      en.SiteHeader.skipToContent,
      en.Consent.acceptAll,
      en.Consent.rejectAll,
      en.Consent.customize,
      en.SiteHeader.brand,
      en.ThemePicker.system,
      en.ThemePicker.light,
      en.ThemePicker.dark,
      en.Consent.settingsButton,
    ];
    const reached: string[] = [];
    for (let step = 0; step < expected.length; step++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement)) return null;
        const style = getComputedStyle(element);
        return {
          name: (element.textContent ?? "").trim().slice(0, 80),
          ring:
            style.outlineStyle !== "none" &&
            Number.parseFloat(style.outlineWidth) >= 2,
        };
      });
      expect(focused?.ring, `focus ring on ${focused?.name}`).toBe(true);
      reached.push(focused?.name ?? "");
    }
    expect(reached).toEqual(expected);
  });
});

test.describe("cookie consent", () => {
  test("nothing but the page loads before a choice: no cookie is set", async ({
    page,
    context,
  }) => {
    const response = await page.goto("/");
    expect(response?.headers()["set-cookie"]).toBeUndefined();
    await expect(banner(page)).toBeVisible();
    await waitForHydration(page);

    expect(await context.cookies()).toEqual([]);
  });

  test("Accept all, Reject all and Customize look the same", async ({
    page,
  }) => {
    await page.goto("/");
    const buttons = banner(page).getByRole("button");
    await expect(buttons).toHaveCount(3);
    const looks = await buttons.evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return [
          element.className,
          style.backgroundColor,
          style.color,
          style.fontSize,
          style.fontWeight,
          Math.round(box.height),
        ].join(" ");
      }),
    );
    expect(new Set(looks).size).toBe(1);
  });

  test("Accept all saves the choice in a first-party, Lax, Secure, server-only cookie that lasts across a reload", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    await banner(page)
      .getByRole("button", { name: en.Consent.acceptAll })
      .click();
    await expect(banner(page)).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: en.Consent.saved }),
    ).toBeAttached();

    const cookie = await consentCookie(context);
    expect(cookie.value).toMatch(/^v1\.analytics\.\d{10}$/);
    expect(
      Math.abs(Number(cookie.value.split(".")[2]) - nowSeconds()),
    ).toBeLessThan(120);
    expect(cookie).toMatchObject({
      // Host-only: no Domain attribute, so no other subdomain gets it.
      domain: new URL(baseURL ?? "").hostname,
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    });
    // 180 days, give or take the test's own time.
    const days = (cookie.expires - Date.now() / 1000) / 86_400;
    expect(days).toBeGreaterThan(179.9);
    expect(days).toBeLessThanOrEqual(180);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
    await waitForHydration(page);
    await openSettingsFromFooter(page);
    await expect(analyticsCheckbox(page)).toBeChecked();
  });

  test("Reject all sets only the necessary consent cookie, with nothing allowed", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    await banner(page)
      .getByRole("button", { name: en.Consent.rejectAll })
      .click();
    await expect(banner(page)).toHaveCount(0);

    const cookies = await context.cookies();
    expect(cookies.map((cookie) => cookie.name)).toEqual(["consent"]);
    expect(cookies[0]?.value).toMatch(/^v1\.none\.\d{10}$/);

    await page.reload();
    await expect(banner(page)).toHaveCount(0);
    expect((await context.cookies()).map((cookie) => cookie.name)).toEqual([
      "consent",
    ]);
  });

  test("Reject all works before any script runs, as a plain form", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await banner(page)
      .getByRole("button", { name: en.Consent.rejectAll })
      .click();
    await expect(banner(page)).toHaveCount(0);
    expect((await consentCookie(context)).value).toMatch(/^v1\.none\./);
    await context.close();
  });

  test("Customize opens the settings, where a choice is saved and the dialog closes", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    await banner(page)
      .getByRole("button", { name: en.Consent.customize })
      .click();
    await expect(settingsDialog(page)).toBeVisible();
    await expect(
      settingsDialog(page).getByRole("checkbox", {
        name: en.Consent.necessaryLabel,
      }),
    ).toBeChecked();
    await expect(analyticsCheckbox(page)).not.toBeChecked();

    await settingsDialog(page).getByText(en.Consent.analyticsLabel).click();
    await expect(analyticsCheckbox(page)).toBeChecked();
    await settingsDialog(page)
      .getByRole("button", { name: en.Consent.save })
      .click();
    await expect(settingsDialog(page)).toHaveCount(0);
    await expect(banner(page)).toHaveCount(0);
    expect((await consentCookie(context)).value).toMatch(/^v1\.analytics\./);
  });

  test("the footer reopens the settings to change a choice; Escape closes them and returns focus", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    await banner(page)
      .getByRole("button", { name: en.Consent.acceptAll })
      .click();
    await expect(banner(page)).toHaveCount(0);

    const footerButton = page
      .getByRole("contentinfo")
      .getByRole("button", { name: en.Consent.settingsButton });
    await footerButton.focus();
    await page.keyboard.press("Enter");
    await expect(settingsDialog(page)).toBeVisible();
    await expect(analyticsCheckbox(page)).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(settingsDialog(page)).toHaveCount(0);
    await expect(footerButton).toBeFocused();

    await openSettingsFromFooter(page);
    await settingsDialog(page).getByText(en.Consent.analyticsLabel).click();
    await expect(analyticsCheckbox(page)).not.toBeChecked();
    await settingsDialog(page)
      .getByRole("button", { name: en.Consent.save })
      .click();
    await expect(settingsDialog(page)).toHaveCount(0);
    expect((await consentCookie(context)).value).toMatch(/^v1\.none\./);
  });

  test("a Global Privacy Control signal counts as Reject all: no banner, no cookie", async ({
    browser,
    extraHTTPHeaders,
  }) => {
    // Options given here replace the project's, so keep its headers (the
    // Vercel bypass on a preview run).
    const context = await browser.newContext({
      extraHTTPHeaders: { ...extraHTTPHeaders, "Sec-GPC": "1" },
    });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
    await waitForHydration(page);
    expect(await context.cookies()).toEqual([]);

    await openSettingsFromFooter(page);
    await expect(settingsDialog(page)).toContainText(en.Consent.gpcNote);
    await expect(analyticsCheckbox(page)).not.toBeChecked();
    await context.close();
  });

  for (const [label, value] of [
    ["an edited", () => `v1.analytics-ads.${nowSeconds()}`],
    ["an older version's", () => `v0.analytics.${nowSeconds()}`],
    ["an expired", () => `v1.analytics.${nowSeconds() - 181 * 86_400}`],
  ] as const) {
    test(`${label} consent cookie counts as no choice: the banner asks again with everything off`, async ({
      page,
      context,
      baseURL,
    }) => {
      await context.addCookies([
        { name: "consent", value: value(), url: baseURL ?? "" },
      ]);
      await page.goto("/");
      await expect(banner(page)).toBeVisible();
      await waitForHydration(page);
      await banner(page)
        .getByRole("button", { name: en.Consent.customize })
        .click();
      await expect(analyticsCheckbox(page)).not.toBeChecked();
    });
  }

  test("the server refuses a forged form and keeps the choice in effect", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    // The Accept button with its value changed, as a crafted request would send.
    await banner(page)
      .getByRole("button", { name: en.Consent.acceptAll })
      .evaluate((button) => button.setAttribute("value", "yes"));
    await banner(page)
      .getByRole("button", { name: en.Consent.acceptAll })
      .click();

    await expect(banner(page)).toContainText(en.Consent.error);
    await expect(
      page.getByRole("status").filter({ hasText: en.Consent.error }),
    ).toBeAttached();
    expect(await context.cookies()).toEqual([]);
  });
});

test.describe("theme picker", () => {
  test("a choice sets the theme on <html> from the server and lasts across a reload", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await waitForHydration(page);
    const html = page.locator("html");
    await expect(html).not.toHaveAttribute("data-theme");
    const group = page.getByRole("group", { name: en.ThemePicker.label });
    await expect(
      group.getByRole("button", { name: en.ThemePicker.system }),
    ).toHaveAttribute("aria-pressed", "true");

    await group.getByRole("button", { name: en.ThemePicker.dark }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(
      group.getByRole("button", { name: en.ThemePicker.dark }),
    ).toHaveAttribute("aria-pressed", "true");
    const theme = (await context.cookies()).find(
      (cookie) => cookie.name === "theme",
    );
    expect(theme).toMatchObject({
      value: "dark",
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    });

    // The server sets it in the first HTML, so there is no flash.
    const response = await page.reload();
    expect(await response?.text()).toMatch(/<html[^>]*data-theme="dark"/);

    await waitForHydration(page);
    await group.getByRole("button", { name: en.ThemePicker.system }).click();
    await expect(html).not.toHaveAttribute("data-theme");
    await expect
      .poll(async () =>
        (await context.cookies()).some((cookie) => cookie.name === "theme"),
      )
      .toBe(false);
  });
});

test.describe("error pages", () => {
  test("a missing page answers 404 with the frame, a plain message and the way home", async ({
    page,
  }) => {
    const response = await page.goto(MISSING_PAGE);
    expect(response?.status()).toBe(404);
    // Rendered on the server, not filled in by the browser.
    const html = (await response?.text()) ?? "";
    expect(html).toContain(en.NotFoundPage.title);
    expect(html).not.toContain('id="__next_error__"');

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle(new RegExp(en.NotFoundPage.title));
    // Next.js adds it to every 404 response; one tag, not two. On Vercel the
    // 404 status comes from the platform's routing rather than the render,
    // so its build leaves the tag out; the 404 status alone keeps the page
    // out of search results.
    const robots = page.locator('meta[name="robots"]');
    if (testsDeployment) {
      expect(await robots.count()).toBeLessThanOrEqual(1);
      for (const tag of await robots.all()) {
        await expect(tag).toHaveAttribute("content", "noindex");
      }
    } else {
      await expect(robots).toHaveAttribute("content", "noindex");
    }
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByRole("main")).toContainText(en.NotFoundPage.text);
    const home = page.getByRole("link", { name: en.NotFoundPage.home });
    await expect(home).toHaveAttribute("href", "/");
    await home.click();
    await expect(page).toHaveURL("/");
  });

  test("a missing page in the pseudo-locale is translated and links home in it", async ({
    page,
  }) => {
    const response = await page.goto(pseudoLocalePath(MISSING_PAGE));
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", PSEUDO_LOCALE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      pseudoLocalize(en.NotFoundPage.title),
    );
    await expect(
      page.getByRole("link", { name: pseudoLocalize(en.NotFoundPage.home) }),
    ).toHaveAttribute("href", `/${PSEUDO_LOCALE}`);
    await expect(
      page.getByRole("banner").getByRole("link", {
        name: pseudoLocalize(en.SiteHeader.brand),
      }),
    ).toHaveAttribute("href", `/${PSEUDO_LOCALE}`);
    expect(await untranslatedText(page)).toEqual([]);
  });

  test("an unknown locale also shows the 404 page in the frame", async ({
    page,
  }) => {
    // Next.js sends this one as an empty shell the browser fills in (D-032).
    const response = await page.goto("/fr");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      en.NotFoundPage.title,
    );
    await expect(page.getByRole("banner")).toBeVisible();
  });

  test("a server error answers 500 with the frame and a plain message, never the details", async ({
    page,
  }) => {
    test.skip(testsDeployment, FAILING_PAGE_SKIP_REASON);
    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));

    const response = await page.goto(FAILING_PAGE);
    expect(response?.status()).toBe(500);
    expect(await response?.text()).not.toContain(SECRET_DETAIL);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      en.ErrorPage.title,
    );
    await expect(page.getByRole("main")).toContainText(en.ErrorPage.text);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(
      page.getByRole("button", { name: en.ErrorPage.retry }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: en.ErrorPage.home }),
    ).toHaveAttribute("href", "/");
    await expect(page.locator("body")).not.toContainText(SECRET_DETAIL);
    await expect(page.locator("body")).not.toContainText(/digest|stack/i);
    expect(browserErrors.join(" ")).not.toContain(SECRET_DETAIL);
  });

  test("a server error in the pseudo-locale is translated", async ({
    page,
  }) => {
    test.skip(testsDeployment, FAILING_PAGE_SKIP_REASON);
    const response = await page.goto(pseudoLocalePath(FAILING_PAGE));
    expect(response?.status()).toBe(500);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      pseudoLocalize(en.ErrorPage.title),
    );
    await expect(
      page.getByRole("link", { name: pseudoLocalize(en.ErrorPage.home) }),
    ).toHaveAttribute("href", `/${PSEUDO_LOCALE}`);
    expect(await untranslatedText(page)).toEqual([]);
  });
});
