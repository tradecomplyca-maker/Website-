import { expect, test, type Page } from "@playwright/test";

import {
  formatMoney,
  STRESS_LISTINGS,
  STRESS_NAMES,
  STRESS_TOKENS,
} from "../fixtures/stress-content";
import { checkLayout, expectLayoutSafe } from "./support/layout";
import { applyPseudoLocale } from "./support/pseudo-locale";
import { RESPONSIVE_TAG } from "./support/viewports";

// The layout check's own tests (P0-18, D-026). Each puts a deliberately
// broken element into the real home page, with the production stylesheet,
// and proves the check fails on it, then fixes the element the way
// docs/UI.md asks and proves the check passes. Nothing here is part of the
// app: the elements exist only in the test's browser. Tests tagged
// @responsive run at all six widths; the rest don't depend on the width and
// run once, at 1280 × 720 px.

/** Adds markup to the page; inline styles are allowed by the policy's style-src-attr. */
async function inject(
  page: Page,
  html: string,
  into = "body",
  where: InsertPosition = "beforeend",
): Promise<void> {
  await page.locator(into).evaluate(
    (element, [markup, position]) => {
      element.insertAdjacentHTML(position, markup);
    },
    [html, where] as const,
  );
}

async function setStyle(
  page: Page,
  selector: string,
  style: string,
): Promise<void> {
  await page.locator(selector).evaluate((element, css) => {
    element.setAttribute("style", css);
  }, style);
}

const rulesOf = async (page: Page) =>
  (await checkLayout(page)).map((issue) => issue.rule);

/** $99,999.99, the highest list price. */
const TOP_PRICE = formatMoney(STRESS_LISTINGS[0].price);

test.beforeEach(async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  // Only the page's content is kept, without the site's frame (the cookie
  // banner, the sticky header and the footer, P0-14), so the test's
  // elements are the only layers. The frame is checked as part of every
  // page in the page tests (tests/e2e/site-shell.spec.ts). After hydration,
  // or React would put the frame back; React Aria adds this style once its
  // buttons have hydrated.
  await expect(page.locator("style#react-aria-pressable-style")).toBeAttached();
  await page.evaluate(() => {
    const main = document.querySelector("main");
    if (main === null) throw new Error("the home page has no <main>");
    document.body.replaceChildren(main);
    document.documentElement.style.removeProperty("--header-space");
  });
  // The page itself passes, so every failure below comes from the test's element.
  expect(await checkLayout(page)).toEqual([]);
});

// ---- The page fits the screen ----------------------------------------------

test(
  "an element 1 px wider than the screen fails the check at every width (321 px at 320 px)",
  { tag: RESPONSIVE_TAG },
  async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    const block = (size: number) =>
      `position: absolute; inset-block-start: 0; inset-inline-start: 0; inline-size: ${size}px; block-size: 8px`;
    await inject(
      page,
      `<div id="harness-too-wide" style="${block(width)}"></div>`,
    );

    // Exactly as wide as the screen: fine.
    expect(await checkLayout(page)).toEqual([]);

    await setStyle(page, "#harness-too-wide", block(width + 1));
    const issues = await checkLayout(page);

    expect(issues.map((issue) => issue.rule)).toEqual([
      "page-overflow",
      "element-overflow",
    ]);
    expect(issues[1]?.message).toBe(
      `<div#harness-too-wide> reaches 1 px past the inline-end (right) edge of the ${width} px viewport`,
    );
    // What a page test sees: a failure naming the element.
    await expect(expectLayoutSafe(page)).rejects.toThrow(
      `Layout check failed on ${page.url()} at ${width} × ${page.viewportSize()?.height} px:\n  - [page-overflow] the page is ${width + 1} px wide`,
    );
  },
);

test(
  "a right-to-left page overflows past its inline end, the left edge",
  { tag: RESPONSIVE_TAG },
  async ({ page }) => {
    // At the touch widths the browser widens its viewport around the
    // overflow, which moves the page; the edges must still be named right.
    const width = page.viewportSize()?.width ?? 0;
    await page
      .locator("html")
      .evaluate((html) => html.setAttribute("dir", "rtl"));
    await inject(
      page,
      `<div id="harness-too-wide" style="position: absolute; inset-block-start: 0; inset-inline-start: 0; inline-size: ${width + 1}px; block-size: 8px"></div>`,
    );

    const issues = await checkLayout(page);

    expect(issues.map((issue) => issue.rule)).toEqual([
      "page-overflow",
      "element-overflow",
    ]);
    expect(issues[1]?.message).toBe(
      `<div#harness-too-wide> reaches 1 px past the inline-end (left) edge of the ${width} px viewport`,
    );
  },
);

test(
  "a full-bleed 100vw band on a tall page fails where scroll bars take room",
  { tag: RESPONSIVE_TAG },
  async ({ page, isMobile }) => {
    await inject(
      page,
      '<section id="harness-band" style="inline-size: 100vw; block-size: 40px">Featured</section><div style="block-size: 3000px"></div>',
    );

    // Desktop browsers with classic scroll bars give the page's scroll bar
    // about 15 px, so 100vw is wider than the page; phones and tablets draw
    // their scroll bar over the page.
    const rules = await rulesOf(page);
    if (isMobile) {
      expect(rules).toEqual([]);
    } else {
      expect(rules).toEqual(["page-overflow", "element-overflow"]);
    }

    await setStyle(
      page,
      "#harness-band",
      "inline-size: 100%; block-size: 40px",
    );
    expect(await checkLayout(page)).toEqual([]);
  },
);

test(
  "a phone page laid out wider than the screen fails (viewport meta tag)",
  { tag: RESPONSIVE_TAG },
  async ({ page, isMobile }) => {
    // What phones do when the tag is missing: lay the page out 980 px wide.
    await page
      .locator('meta[name="viewport"]')
      .evaluate((meta) => meta.setAttribute("content", "width=980"));

    // The browser applies the change a few frames later. Desktop browsers
    // ignore the tag.
    if (isMobile) {
      await expect.poll(() => rulesOf(page)).toContain("viewport-width");
    } else {
      expect(await checkLayout(page)).toEqual([]);
    }
  },
);

test("overflow-x: hidden on the page doesn't hide a too-wide element", async ({
  page,
}) => {
  await setStyle(page, "body", "overflow-x: hidden");
  await inject(
    page,
    '<div id="harness-wide" style="inline-size: 3000px; block-size: 10px"></div>',
    "main",
  );

  const issues = await checkLayout(page);

  expect(issues.map((issue) => issue.rule)).toContain("element-overflow");
  expect(issues.map((issue) => issue.message).join("\n")).toContain(
    "<div#harness-wide> reaches",
  );
});

test("an absolutely positioned box isn't hidden by a box it isn't placed in", async ({
  page,
}) => {
  // overflow: hidden clips only what is placed inside the box. This
  // positioned child is placed in the page, so it shows, cut off by the
  // screen's left edge.
  await inject(
    page,
    '<div style="overflow: hidden"><div id="harness-escaped" style="position: absolute; inset-block-start: 200px; inset-inline-start: -100px; inline-size: 260px; block-size: 30px">Cut off text</div></div>',
  );
  expect(await rulesOf(page)).toEqual(["element-overflow"]);

  await setStyle(
    page,
    "#harness-escaped",
    "position: absolute; inset-block-start: 200px; inset-inline-start: 0; inline-size: 260px; block-size: 30px",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("wide content passes inside a declared sideways scroller only", async ({
  page,
}) => {
  await inject(
    page,
    '<div id="harness-scroller" style="overflow-x: auto"><table style="inline-size: 3000px"><tr><td>Compare</td></tr></table></div>',
    "main",
  );
  expect(await rulesOf(page)).toEqual(["element-overflow"]);

  await page
    .locator("#harness-scroller")
    .evaluate((scroller) => scroller.setAttribute("data-layout", "scroller"));
  expect(await checkLayout(page)).toEqual([]);
});

// ---- Content fits its box ---------------------------------------------------

test("a 60-character name or a long URL escapes a narrow box until it is truncated or wraps", async ({
  page,
}) => {
  for (const [id, text] of [
    ["harness-name", STRESS_NAMES.unbroken],
    ["harness-url", STRESS_TOKENS.url],
  ] as const) {
    await inject(
      page,
      `<p id="${id}" style="inline-size: 200px">${text}</p>`,
      "main",
    );
  }

  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual([
    "content-overflow",
    "content-overflow",
  ]);
  expect(issues[0]?.message).toMatch(
    /^the text of <p#harness-name> "AutonomousCustomer[^"]*" reaches [\d.]+ px past the right side of its box;/,
  );

  // The fixes docs/UI.md asks for: a long name truncates with an ellipsis
  // (its component shows the full name on hover and focus); a long URL
  // wraps anywhere.
  await setStyle(
    page,
    "#harness-name",
    "inline-size: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap",
  );
  await setStyle(
    page,
    "#harness-url",
    "inline-size: 200px; overflow-wrap: anywhere",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("a link's text is measured against the heading that holds it", async ({
  page,
}) => {
  // The link is inline, so its text is laid out by the heading's box.
  await inject(
    page,
    `<h3 id="harness-title" style="inline-size: 200px"><a href="#">${STRESS_NAMES.unbroken}</a></h3>`,
    "main",
  );
  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual(["content-overflow"]);
  expect(issues[0]?.message).toMatch(
    /^the text of <a> "AutonomousCustomer[^"]*" reaches [\d.]+ px past the right side of <h3#harness-title>/,
  );

  await setStyle(
    page,
    "#harness-title",
    "inline-size: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test(
  "a 60-character name in a card grid spills into the next card until it is truncated",
  { tag: RESPONSIVE_TAG },
  async ({ page }) => {
    // A listing grid: as many columns of at least 240 px as fit, which
    // don't grow with their content. The name is wider than one at every
    // width; the top price fits.
    await inject(
      page,
      `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 16px"><article><h3 id="harness-card-title"><a href="#">${STRESS_NAMES.unbroken}</a></h3><p>${TOP_PRICE}</p></article><article><h3>Other listing</h3><p>${TOP_PRICE}</p></article><article><h3>Third listing</h3><p>${TOP_PRICE}</p></article></div>`,
      "main",
    );
    expect(await rulesOf(page)).toContain("content-overflow");

    await setStyle(
      page,
      "#harness-card-title",
      "overflow: hidden; text-overflow: ellipsis; white-space: nowrap",
    );
    expect(await checkLayout(page)).toEqual([]);
  },
);

test("text in a fixed-height box fails, also when a child block holds it", async ({
  page,
}) => {
  await inject(
    page,
    `<p id="harness-fixed-height" style="inline-size: 120px; block-size: 24px">${STRESS_NAMES.spaced}</p><div id="harness-fixed-parent" style="inline-size: 140px; block-size: 24px"><p>${STRESS_NAMES.spaced}</p></div><div id="harness-pill" style="display: flex; align-items: center; block-size: 24px; inline-size: 140px"><span>${STRESS_NAMES.spaced}</span></div><p>Next</p>`,
    "main",
  );
  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual([
    "content-overflow",
    "content-overflow",
    "content-overflow",
  ]);
  expect(issues.map((issue) => issue.message).join("\n")).toMatch(
    /the text of <p#harness-fixed-height> [^\n]+past the bottom of its box[\s\S]*the text of <p> [^\n]+past the bottom of <div#harness-fixed-parent>[\s\S]*the text of <span> [^\n]+ past the (top|bottom) of <div#harness-pill>/,
  );

  // docs/UI.md: no fixed heights on anything that holds text.
  await setStyle(
    page,
    "#harness-fixed-height",
    "inline-size: 120px; min-block-size: 24px",
  );
  await setStyle(
    page,
    "#harness-fixed-parent",
    "inline-size: 140px; min-block-size: 24px",
  );
  await setStyle(
    page,
    "#harness-pill",
    "display: flex; align-items: center; min-block-size: 24px; inline-size: 140px",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("a flex child without min-width: 0 pushes the buy button out of its row", async ({
  page,
}) => {
  await inject(
    page,
    `<div style="display: flex; inline-size: 260px"><div id="harness-grow"><p style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">${STRESS_NAMES.spaced}</p></div><button type="button">Buy</button></div>`,
    "main",
  );
  expect(await rulesOf(page)).toEqual(["content-overflow"]);

  await setStyle(page, "#harness-grow", "min-inline-size: 0");
  expect(await checkLayout(page)).toEqual([]);
});

test("text cut off by overflow: hidden fails unless it is truncated on purpose", async ({
  page,
}) => {
  // A rounded card that hides overflow, holding a name and the top price
  // on one line: the price is silently cut off.
  await inject(
    page,
    `<div id="harness-card" style="inline-size: 200px; overflow: hidden; border-radius: 8px; white-space: nowrap">Support agent pro · ${TOP_PRICE}</div>`,
    "main",
  );
  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual(["clipped-content"]);
  expect(issues[0]?.message).toMatch(
    /^the text of <div#harness-card> "Support agent pro · \$99,999\.99" is cut off: it reaches [\d.]+ px past the right side of its box/,
  );

  await setStyle(
    page,
    "#harness-card",
    "inline-size: 200px; overflow: hidden; border-radius: 8px",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("spaces kept at a line break by pre-wrap don't count as overflow", async ({
  page,
}) => {
  await inject(
    page,
    '<p style="inline-size: 180px; white-space: pre-wrap">This agent reads your inbox and drafts replies. It never sends anything without approval.     Works with Gmail and Outlook.</p>',
    "main",
  );
  expect(await checkLayout(page)).toEqual([]);
});

// ---- Layers ---------------------------------------------------------------

test("a fixed or sticky element must declare its layer", async ({ page }) => {
  await inject(
    page,
    '<nav id="harness-pinned" style="position: sticky; inset-block-start: 0">Menu</nav>',
    "main",
  );
  expect(await rulesOf(page)).toEqual(["unmarked-layer"]);

  await page
    .locator("#harness-pinned")
    .evaluate((nav) => nav.setAttribute("data-layout", "sticky"));
  expect(await checkLayout(page)).toEqual([]);
});

test("a fixed header that covers the top of the page fails", async ({
  page,
}) => {
  await inject(
    page,
    '<header id="harness-header" data-layout="header" style="position: fixed; inset-block-start: 0; inset-inline: 0; block-size: 96px; z-index: var(--z-index-header); background: var(--color-canvas)">AI Market</header>',
  );

  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual(["layer-covers-content"]);
  expect(issues[0]?.message).toMatch(
    /^<header#harness-header\[data-layout="header"\]> "AI Market" covers the text of <h1[^>]*> "AI Market" with the page scrolled to the start/,
  );

  // The page leaves room for the header.
  await setStyle(page, "body", "padding-block-start: 96px");
  expect(await checkLayout(page)).toEqual([]);
});

test("a bottom bar that covers the end of the page fails", async ({ page }) => {
  await inject(
    page,
    '<div style="block-size: 2000px"></div><button id="harness-last">Report this listing</button>',
    "main",
  );
  await inject(
    page,
    '<div id="harness-buy-bar" data-layout="sticky" style="position: fixed; inset-block-end: 0; inset-inline: 0; block-size: 72px; z-index: var(--z-index-sticky); background: var(--color-surface)"><button>Buy now</button></div>',
  );

  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual(["layer-covers-content"]);
  expect(issues[0]?.message).toContain(
    'covers <button#harness-last> "Report this listing" with the page scrolled to the end',
  );

  // Bottom padding so nothing hides behind the bar (docs/UI.md).
  await setStyle(page, "main", "padding-block-end: 72px");
  expect(await checkLayout(page)).toEqual([]);
});

test("a sticky table header below the fold may cover the rows it sticks over", async ({
  page,
}) => {
  // Pinned to the top but placed low on the first screen: once scrolled,
  // covering the rows under it is what it is for.
  const rows = Array.from(
    { length: 60 },
    (_, index) => `<tr><td>Item ${index + 1}</td><td>${TOP_PRICE}</td></tr>`,
  ).join("");
  await inject(
    page,
    `<div style="block-size: 70vh"></div><table><thead data-layout="sticky" style="position: sticky; inset-block-start: 0; z-index: var(--z-index-sticky); background: var(--color-canvas)"><tr><th>Name</th><th>Price</th></tr></thead><tbody>${rows}</tbody></table>`,
    "main",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("a toast on top of the buy bar fails", async ({ page }) => {
  await setStyle(page, "main", "padding-block-end: 72px");
  await inject(
    page,
    '<div id="harness-buy-bar" data-layout="sticky" style="position: fixed; inset-block-end: 0; inset-inline: 0; block-size: 72px; z-index: var(--z-index-sticky)"><button>Buy now</button></div><div id="harness-toast" data-layout="toast" role="status" style="position: fixed; inset-block-end: 16px; inset-inline: 16px; block-size: 48px; z-index: var(--z-index-toast)">Added to cart</div>',
  );
  expect(await rulesOf(page)).toEqual(["layers-overlap"]);

  // Above the bar, as docs/UI.md places toasts on phones.
  await setStyle(
    page,
    "#harness-toast",
    "position: fixed; inset-block-end: 88px; inset-inline: 16px; block-size: 48px; z-index: var(--z-index-toast)",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("a toast over a form's submit button fails", async ({ page }) => {
  await inject(
    page,
    `<form><button id="harness-pay" type="submit">Pay ${TOP_PRICE}</button></form>`,
    "main",
  );
  await inject(
    page,
    '<div id="harness-toast" data-layout="toast" role="status" style="position: fixed; inset-block-start: 100px; inset-inline: 0; block-size: 80px; z-index: var(--z-index-toast)">Saved</div>',
  );
  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual(["toast-covers-control"]);
  expect(issues[0]?.message).toContain(
    `covers <button#harness-pay> "Pay ${TOP_PRICE}" with the page scrolled to the start`,
  );

  // Top right on laptops (docs/UI.md), clear of the button.
  await setStyle(
    page,
    "#harness-toast",
    "position: fixed; inset-block-start: 16px; inset-inline-end: 16px; inline-size: 240px; block-size: 48px; z-index: var(--z-index-toast)",
  );
  expect(await checkLayout(page)).toEqual([]);
});

test("dialogs fit the screen, show above the header and keep their buttons clear of toasts", async ({
  page,
}) => {
  const header =
    "position: sticky; inset-block-start: 0; block-size: 64px; z-index: var(--z-index-header); background: var(--color-canvas)";
  const dialog = (layer: string, size = "block-size: 300px") =>
    `position: fixed; inset-block-start: 32px; inset-inline: 32px; ${size}; z-index: var(--z-index-${layer}); background: var(--color-surface)`;
  await inject(
    page,
    `<header id="harness-header" data-layout="header" style="${header}">AI Market</header>`,
    "body",
    "afterbegin",
  );
  await inject(
    page,
    `<div id="harness-dialog" data-layout="dialog" role="dialog" aria-label="Filters" style="${dialog("base")}"><div style="block-size: 200px"></div><button id="harness-apply">Apply filters</button></div>`,
  );

  // Under the header: the header shows on top of it.
  expect(await rulesOf(page)).toEqual(["dialog-covered"]);

  // Taller than the screen: its close button could end up off screen.
  await setStyle(
    page,
    "#harness-dialog",
    dialog("dialog", "block-size: 2000px"),
  );
  expect(await rulesOf(page)).toEqual(["dialog-outside-viewport"]);

  await setStyle(page, "#harness-dialog", dialog("dialog"));
  expect(await checkLayout(page)).toEqual([]);

  // A toast over the dialog's button, 200 px down in the dialog.
  await inject(
    page,
    '<div id="harness-toast" data-layout="toast" role="status" style="position: fixed; inset-block-start: 224px; inset-inline: 32px; block-size: 48px; z-index: var(--z-index-toast)">Saved</div>',
  );
  const issues = await checkLayout(page);
  expect(issues.map((issue) => issue.rule)).toEqual(["toast-covers-control"]);
  expect(issues[0]?.message).toContain(
    'covers <button#harness-apply> "Apply filters"',
  );
});

test("a dialog's backdrop and panel count as one dialog above the header, which still may not cover them", async ({
  page,
}) => {
  const header = (layer: string) =>
    `position: sticky; inset-block-start: 0; block-size: 64px; z-index: var(--z-index-${layer}); background: var(--color-canvas)`;
  await inject(
    page,
    `<header id="harness-header" data-layout="header" style="${header("header")}">AI Market</header>`,
    "body",
    "afterbegin",
  );
  // As src/components/ui/dialog.tsx renders them: siblings, the full-screen
  // backdrop on the overlay layer and the panel, over the header, above it;
  // and, as React Aria leaves an open modal, everything but the panel inert,
  // which the browser's hit test skips.
  await inject(
    page,
    '<div data-layout="dialog" aria-hidden="true" inert style="position: fixed; inset: 0; z-index: var(--z-index-overlay)"></div><div data-layout="dialog" role="dialog" aria-label="Filters" style="position: fixed; inset-block-start: 0; inset-inline: 32px; block-size: 300px; z-index: var(--z-index-dialog); background: var(--color-surface)"><button>Apply filters</button></div>',
  );
  await page
    .locator("#harness-header")
    .evaluate((element) => element.setAttribute("inert", ""));
  expect(await checkLayout(page)).toEqual([]);

  // A header raised above both shows on top of each, inert or not.
  await setStyle(page, "#harness-header", header("toast"));
  expect(await rulesOf(page)).toEqual(["dialog-covered", "dialog-covered"]);
  expect(
    await page.locator("[inert]").count(),
    "the check puts inert back",
  ).toBe(2);
});

// ---- Pseudo-locale --------------------------------------------------------

test("the pseudo-locale makes the page's text about 35% longer, in brackets", async ({
  page,
}) => {
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("AI Market");

  expect(await applyPseudoLocale(page)).toBeGreaterThan(0);

  // 9 characters, accented, plus 4 (35%, rounded up) and the brackets.
  await expect(heading).toHaveText("[ÅÎ Mårkét one]");
  expect(await checkLayout(page)).toEqual([]);
});
