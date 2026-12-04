import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { THEMES } from "../../src/lib/design-tokens";
import { expectLayoutSafe } from "../e2e/support/layout";
import { applyPseudoLocale } from "../e2e/support/pseudo-locale";
import { RESPONSIVE_TAG } from "../e2e/support/viewports";

// The UI primitives in the /dev/ui gallery (P0-12a, D-027), at each of the
// six test widths: axe finds no WCAG 2.1 or 2.2 A and AA violations in
// either theme, the layout check passes (also with every text 35% longer),
// the keyboard reaches every control in order with a visible focus ring,
// Enter and Space press buttons, a loading button ignores presses, and
// touch targets are big enough. The gallery shows each component in the
// light and the dark theme side by side, so every run covers both.

const GALLERY = "/dev/ui";

/** The WCAG A and AA rules axe checks: 2.0, 2.1 and 2.2 (.claude/rules/ui.md asks for 2.2 AA). */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Every control the keyboard must reach in the component sections. */
const INTERACTIVE =
  "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * Opens the gallery and records console errors (a React warning, a failed
 * hydration). Browsers ask for /favicon.ico on their own while the app has
 * none, which the 404 for is not.
 */
async function openGallery(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.location().url.endsWith("/favicon.ico")
    ) {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto(GALLERY);
  expect(response?.status()).toBe(200);
  // Wait for hydration before touching the page, or React would replace
  // what a test changes. React Aria adds this style in an effect, which
  // runs once the components have hydrated.
  await expect(page.locator("style#react-aria-pressable-style")).toBeAttached();
  return { response, errors };
}

/**
 * The accessible name Chromium gives the focused element in its own
 * accessibility tree, which screen readers read. Playwright's name
 * computation leaves out a progress bar inside a button; Chromium includes
 * its label, so a loading "Save" button is announced as "Saving Save".
 */
async function focusedNameInChromium(page: Page): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: "document.activeElement",
    });
    const { node } = await cdp.send("DOM.describeNode", {
      objectId: result.objectId,
    });
    const { nodes } = await cdp.send("Accessibility.getPartialAXTree", {
      backendNodeId: node.backendNodeId,
      fetchRelatives: false,
    });
    return String(nodes[0]?.name?.value ?? "");
  } finally {
    await cdp.detach();
  }
}

test.describe("/dev/ui components", { tag: RESPONSIVE_TAG }, () => {
  for (const theme of THEMES) {
    test(`pass axe with the system in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const { errors } = await openGallery(page);

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_TAGS)
        // Next.js's development overlay, which production doesn't have.
        .exclude("nextjs-portal")
        .analyze();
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
      expect(errors).toEqual([]);
    });

    test(`fit the screen in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const { errors } = await openGallery(page);
      await expectLayoutSafe(page);
      expect(errors).toEqual([]);
    });
  }

  test("fit the screen with every text 35% longer (pseudo-locale)", async ({
    page,
  }) => {
    await openGallery(page);
    expect(await applyPseudoLocale(page)).toBeGreaterThan(0);
    await expectLayoutSafe(page);
  });

  test("the keyboard reaches every control in order, with a visible focus ring", async ({
    page,
  }) => {
    await openGallery(page);

    // Number the controls in document order, then start tabbing from a
    // button placed just before the components.
    const expected = await page
      .locator("#components")
      .evaluate((components, selector) => {
        const controls = [...components.querySelectorAll(selector)];
        controls.forEach((control, index) =>
          control.setAttribute("data-keyboard-index", String(index)),
        );
        const start = document.createElement("button");
        start.id = "keyboard-start";
        start.textContent = "Start";
        components.before(start);
        return controls.length;
      }, INTERACTIVE);
    expect(expected).toBeGreaterThan(40);
    await page.locator("#keyboard-start").focus();

    const reached: number[] = [];
    const missingRing: string[] = [];
    for (let press = 0; press < expected * 2; press++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement)) return null;
        if (!element.closest("#components")) return { outside: true } as const;
        const style = getComputedStyle(element);
        return {
          outside: false,
          index: Number(element.dataset.keyboardIndex ?? -1),
          label: `${element.tagName.toLowerCase()} "${(element.getAttribute("aria-label") ?? element.textContent ?? "").slice(0, 40)}"`,
          ring:
            element.matches(":focus-visible") &&
            style.outlineStyle === "solid" &&
            Number.parseFloat(style.outlineWidth) >= 2,
        } as const;
      });
      if (focused === null || focused.outside) break;
      reached.push(focused.index);
      if (!focused.ring) missingRing.push(focused.label);
    }

    // Every control, once each, in document order, and nothing else.
    expect(reached).toEqual(Array.from({ length: expected }, (_, i) => i));
    expect(missingRing).toEqual([]);
  });

  test("Enter and Space press a button; a loading button ignores every press", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const demo = page.locator(
      '#component-button [data-theme="light"] [data-demo="pending-button"]',
    );
    const save = demo.getByRole("button", { name: "Save", exact: true });
    const finish = demo.getByRole("button", { name: "Finish saving" });
    const presses = demo.locator("output");

    await save.focus();
    await page.keyboard.press("Enter");
    await expect(presses).toHaveAttribute("data-presses", "1");
    await expect(
      save.getByRole("progressbar", { name: "Saving" }),
    ).toBeVisible();

    // While it loads: Enter, Space and the pointer all do nothing, and the
    // button keeps its focus.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await save.click({ force: true });
    await save.click({ force: true });
    await expect(presses).toHaveAttribute("data-presses", "1");
    await expect(save).toBeFocused();
    // Screen readers hear it as loading and unavailable.
    expect(await focusedNameInChromium(page)).toBe("Saving Save");
    await expect(save).toHaveAttribute("aria-disabled", "true");
    await expect(save).toHaveAttribute("data-pending", "true");

    await finish.click();
    await expect(save).not.toHaveAttribute("data-pending", "true");
    await save.focus();
    expect(await focusedNameInChromium(page)).toBe("Save");
    await page.keyboard.press("Space");
    await expect(presses).toHaveAttribute("data-presses", "2");
    expect(errors).toEqual([]);
  });

  test("controls are at least 24 px, and buttons 44 px on touch screens", async ({
    page,
  }) => {
    await openGallery(page);
    const problems = await page
      .locator("#components")
      .evaluate((components, selector) => {
        const touch = matchMedia("(pointer: coarse)").matches;
        return [...components.querySelectorAll<HTMLElement>(selector)].flatMap(
          (control) => {
            // Links inside a sentence are exempt (WCAG 2.5.8).
            if (getComputedStyle(control).display === "inline") return [];
            const { width, height } = control.getBoundingClientRect();
            const minimum = touch && control.tagName === "BUTTON" ? 44 : 24;
            return width + 0.5 >= minimum && height + 0.5 >= minimum
              ? []
              : [
                  `${control.tagName.toLowerCase()} "${(control.getAttribute("aria-label") ?? control.textContent ?? "").slice(0, 40)}" is ${Math.round(width)} × ${Math.round(height)} px, under ${minimum} px`,
                ];
          },
        );
      }, INTERACTIVE);
    expect(problems).toEqual([]);
  });

  test("React Aria's injected style carries the page's nonce", async ({
    page,
  }) => {
    const { response } = await openGallery(page);
    const nonce = response
      ?.headers()
      ["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();

    const style = page.locator("style#react-aria-pressable-style");
    await expect(style).toBeAttached();
    expect(await style.evaluate((element) => element.nonce)).toBe(nonce);
  });
});
