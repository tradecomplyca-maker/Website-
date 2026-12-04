import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { TOAST_TIMEOUT_MS } from "../../src/components/ui/toast-queue";
import { THEMES } from "../../src/lib/design-tokens";
import { expectLayoutSafe } from "../e2e/support/layout";
import { applyPseudoLocale } from "../e2e/support/pseudo-locale";
import { RESPONSIVE_TAG } from "../e2e/support/viewports";
import { STRESS_NAMES } from "../fixtures/stress-content";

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

/** Fails with every WCAG A and AA violation axe finds on the page as it is now. */
async function expectNoAxeViolations(page: Page) {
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
      await expectNoAxeViolations(page);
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

// The overlays (P0-12c, D-029): Dialog, Sheet, Popover, Tooltip,
// DropdownMenu and Toast. Each opens from its demo in the light-theme
// column; it renders on top of the page in the page's theme, so each is
// checked open and closed with the system in either theme.

/** One demo's button, in the light-theme column. */
function demo(page: Page, name: string): Locator {
  return page.locator(`[data-theme="light"] [data-demo="${name}"]`);
}

/** Presses a button with the keyboard, so a toast or the pointer can't get in the way. */
async function pressWithKeyboard(button: Locator) {
  await button.focus();
  await button.press("Enter");
}

/**
 * Moves keyboard focus onto `trigger` the way Tab does, so React Aria
 * treats it as keyboard focus (a tooltip shows at once only then).
 */
async function tabTo(page: Page, trigger: Locator) {
  await trigger.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
}

/**
 * Expects focus on `element` now and still a moment later, so a component
 * that returns focus and then loses it again (in a late effect or timer)
 * fails.
 */
async function expectFocusReturned(page: Page, element: Locator) {
  await expect(element).toBeFocused();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  await expect(element).toBeFocused();
}

/** The toast region; it exists only while a toast shows. */
function toastRegion(page: Page): Locator {
  return page.getByRole("region", { name: "Notifications" });
}

/** Closes every toast with its Dismiss button. */
async function dismissAllToasts(page: Page) {
  const dismiss = toastRegion(page).getByRole("button", { name: "Dismiss" });
  while ((await dismiss.count()) > 0) {
    await pressWithKeyboard(dismiss.first());
  }
  await expect(toastRegion(page)).toHaveCount(0);
}

/** What the page sets while an overlay or a toast is on screen. */
async function pageState(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    return {
      overflow: getComputedStyle(root).overflow,
      toastStart: root.style.getPropertyValue("--toast-space-block-start"),
      toastEnd: root.style.getPropertyValue("--toast-space-block-end"),
    };
  });
}

interface OverlayCase {
  /** The `data-demo` of the demo that opens it. */
  readonly demo: string;
  readonly open: (page: Page) => Promise<Locator>;
  readonly close: (page: Page, overlay: Locator) => Promise<void>;
}

/** Opens by pressing a button and closes with Escape. */
function pressToOpen(
  demoName: string,
  button: string,
  overlay: (page: Page) => Locator,
): OverlayCase {
  return {
    demo: demoName,
    open: async (page) => {
      await demo(page, demoName)
        .getByRole("button", { name: button, exact: true })
        .click();
      const opened = overlay(page);
      await expect(opened).toBeVisible();
      // Focus moves in once React Aria has mounted it; Escape works from
      // there, so wait for it rather than race it.
      await expect
        .poll(() =>
          opened.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        )
        .toBe(true);
      return opened;
    },
    close: async (page, opened) => {
      await page.keyboard.press("Escape");
      await expect(opened).toBeHidden();
    },
  };
}

/** Shows on keyboard focus and hides with Escape. */
function focusToOpen(demoName: string, button: string, text: string) {
  return {
    demo: demoName,
    open: async (page: Page) => {
      await tabTo(
        page,
        demo(page, demoName).getByRole("button", { name: button }),
      );
      const tooltip = page.getByRole("tooltip", { name: text });
      await expect(tooltip).toBeVisible();
      return tooltip;
    },
    close: async (page: Page, tooltip: Locator) => {
      // React Aria listens for Escape from an effect that runs just after
      // the tooltip shows; under load, a press in between is missed, so
      // press again until it hides (a person takes far longer to react).
      await expect(async () => {
        await page.keyboard.press("Escape");
        await expect(tooltip).toBeHidden({ timeout: 1000 });
      }).toPass();
    },
  } satisfies OverlayCase;
}

const OVERLAYS: readonly OverlayCase[] = [
  pressToOpen("dialog", "Rename listing", (page) =>
    page.getByRole("dialog", { name: "Rename listing" }),
  ),
  pressToOpen("alert-dialog", "Delete listing", (page) =>
    page.getByRole("alertdialog", { name: "Delete this listing?" }),
  ),
  pressToOpen("long-dialog", "Read the license", (page) =>
    page.getByRole("dialog", { name: STRESS_NAMES.unbroken }),
  ),
  pressToOpen("sheet", "Filters", (page) =>
    page.getByRole("dialog", { name: "Filters" }),
  ),
  pressToOpen("long-sheet", "Seller details", (page) =>
    page.getByRole("dialog", { name: STRESS_NAMES.spaced }),
  ),
  pressToOpen("popover", "What is medium risk?", (page) =>
    page.getByRole("dialog", { name: "Medium risk" }),
  ),
  pressToOpen("long-popover", "Source", (page) =>
    page.getByRole("dialog", { name: STRESS_NAMES.unbroken }),
  ),
  pressToOpen("menu", "Actions", (page) =>
    page.getByRole("menu", { name: "Actions" }),
  ),
  pressToOpen("long-menu", "Move to", (page) =>
    page.getByRole("menu", { name: "Move to" }),
  ),
  focusToOpen("tooltip", "Download", "A signed link that works for 10 minutes"),
  focusToOpen("long-tooltip", "Seller", STRESS_NAMES.unbroken),
  {
    // Three toasts, one per tone, the info one with stress content. Focus
    // in a toast pauses their timers while the checks run.
    demo: "toasts",
    open: async (page) => {
      const toasts = demo(page, "toasts");
      for (const button of [
        "Show a long toast",
        "Show error",
        "Show success",
      ]) {
        await pressWithKeyboard(toasts.getByRole("button", { name: button }));
      }
      const region = toastRegion(page);
      await expect(region.getByRole("alertdialog")).toHaveCount(3);
      await region.getByRole("alertdialog").first().focus();
      return region;
    },
    close: async (page) => {
      await dismissAllToasts(page);
    },
  },
];

/** The overlay case of one demo. */
function overlayCase(name: string): OverlayCase {
  const overlay = OVERLAYS.find(({ demo: demoName }) => demoName === name);
  if (overlay === undefined) throw new Error(`no overlay case "${name}"`);
  return overlay;
}

test.describe("/dev/ui overlays", { tag: RESPONSIVE_TAG }, () => {
  for (const theme of THEMES) {
    for (const overlay of OVERLAYS) {
      test(`${overlay.demo}: passes axe and the layout check open and closed in the ${theme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme });
        const { errors } = await openGallery(page);
        const before = await pageState(page);

        const opened = await overlay.open(page);
        await expectNoAxeViolations(page);
        await expectLayoutSafe(page);

        await overlay.close(page, opened);
        // Nothing stays behind: scrolling, the toast band, the layers.
        expect(await pageState(page)).toEqual(before);
        await expectNoAxeViolations(page);
        await expectLayoutSafe(page);
        expect(errors).toEqual([]);
      });
    }
  }

  test("Dialog and Sheet declare the dialog layer and use the z-index scale", async ({
    page,
  }) => {
    await openGallery(page);
    for (const overlay of OVERLAYS.filter(({ demo: name }) =>
      ["dialog", "alert-dialog", "sheet"].includes(name),
    )) {
      const opened = await overlay.open(page);
      const layers = await opened.evaluate((element) => {
        const panel = element.closest('[data-layout="dialog"]');
        const backdrop = panel?.previousElementSibling;
        const tokens = getComputedStyle(document.documentElement);
        return {
          panel: panel ? getComputedStyle(panel).zIndex : null,
          backdrop:
            backdrop?.getAttribute("data-layout") === "dialog"
              ? getComputedStyle(backdrop).zIndex
              : null,
          dialog: tokens.getPropertyValue("--z-index-dialog").trim(),
          overlay: tokens.getPropertyValue("--z-index-overlay").trim(),
        };
      });
      expect(layers.panel, overlay.demo).toBe(layers.dialog);
      expect(layers.backdrop, overlay.demo).toBe(layers.overlay);
      await overlay.close(page, opened);
    }
  });

  test("Popover, DropdownMenu and Tooltip sit on the dropdown layer", async ({
    page,
  }) => {
    await openGallery(page);
    const dropdown = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--z-index-dropdown")
        .trim(),
    );
    for (const name of ["popover", "menu", "tooltip"]) {
      const overlay = overlayCase(name);
      const opened = await overlay.open(page);
      const layer = await opened.evaluate((element) => {
        // The positioned box React Aria places: the popover itself, or the
        // tooltip.
        let box: Element | null = element;
        while (box && getComputedStyle(box).position !== "absolute") {
          box = box.parentElement;
        }
        return {
          zIndex: box ? getComputedStyle(box).zIndex : null,
          inLayer: element.closest('[data-layout="dialog"]') !== null,
        };
      });
      expect(layer.zIndex, name).toBe(dropdown);
      // A popover and a menu catch clicks outside them with a fixed,
      // full-screen element in their container, which declares the layer.
      if (name !== "tooltip") expect(layer.inLayer, name).toBe(true);
      await overlay.close(page, opened);
    }
  });

  for (const name of ["dialog", "alert-dialog", "sheet"]) {
    test(`${name}: opens with the keyboard, keeps Tab inside, closes with Escape and returns focus`, async ({
      page,
    }) => {
      const { errors } = await openGallery(page);
      const trigger = demo(page, name).getByRole("button");
      await trigger.focus();
      await page.keyboard.press("Enter");
      const opened = page.locator('[role="dialog"], [role="alertdialog"]');
      await expect(opened).toBeVisible();

      // Focus moved into the dialog (onto the dialog itself, so screen
      // readers read its name first).
      const inside = () =>
        opened.evaluate((dialog) => dialog.contains(document.activeElement));
      expect(await inside()).toBe(true);

      // Tab and Shift+Tab go round the dialog's controls and never leave.
      for (const key of ["Tab", "Shift+Tab"]) {
        const visited = new Set<string>();
        for (let press = 0; press < 16; press++) {
          await page.keyboard.press(key);
          expect(await inside(), `${key} ${press + 1}`).toBe(true);
          visited.add(
            await page.evaluate(() => {
              const element = document.activeElement;
              return `${element?.tagName ?? ""} ${element?.getAttribute("aria-label") ?? element?.textContent ?? ""}`;
            }),
          );
        }
        // At least the close button and the action buttons.
        expect(visited.size, key).toBeGreaterThanOrEqual(3);
      }

      // The page behind is out of reach for screen readers and the pointer.
      expect(
        await page
          .locator("#components")
          .evaluate((components) => components.closest("[inert]") !== null),
      ).toBe(true);

      await page.keyboard.press("Escape");
      await expect(opened).toBeHidden();
      await expectFocusReturned(page, trigger);
      expect(errors).toEqual([]);
    });
  }

  test("a menu inside a dialog closes on its own with Escape, then the dialog does", async ({
    page,
  }) => {
    await openGallery(page);
    const trigger = demo(page, "dialog").getByRole("button", {
      name: "Rename listing",
    });
    await pressWithKeyboard(trigger);
    const dialog = page.getByRole("dialog", { name: "Rename listing" });
    const suggestions = dialog.getByRole("button", { name: "Suggestions" });
    await pressWithKeyboard(suggestions);
    const menu = page.getByRole("menu", { name: "Suggestions" });
    await expect(menu).toBeVisible();
    // It renders inside the dialog's panel, where screen readers can reach it.
    expect(
      await menu.evaluate((element) => {
        const panel = element.closest('[data-layout="dialog"]');
        return panel?.querySelector('[role="dialog"]') !== null;
      }),
    ).toBe(true);
    await expect(
      page.getByRole("menuitem", { name: "Use the short name" }),
    ).toBeFocused();
    await expectLayoutSafe(page);

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(dialog).toBeVisible();
    await expectFocusReturned(page, suggestions);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expectFocusReturned(page, trigger);
  });

  test("an alert dialog ignores a click outside; a dialog closes on one", async ({
    page,
  }) => {
    await openGallery(page);
    const viewport = page.viewportSize();
    if (viewport === null) throw new Error("no viewport");

    const alert = await overlayCase("alert-dialog").open(page);
    await page.mouse.click(2, viewport.height / 2);
    await expect(alert).toBeVisible();
    // Focus stays in it (React Aria brings it back from the page), so
    // Escape still closes it.
    await expect
      .poll(() =>
        alert.evaluate((element) => element.contains(document.activeElement)),
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(alert).toBeHidden();

    // A sheet leaves some backdrop showing at every width.
    const sheet = await overlayCase("sheet").open(page);
    await page.mouse.click(viewport.width - 2, 2);
    await expect(sheet).toBeHidden();
  });

  test("a popover opens with the keyboard, takes focus, and returns it on Escape", async ({
    page,
  }) => {
    await openGallery(page);
    const trigger = demo(page, "popover").getByRole("button");
    await pressWithKeyboard(trigger);
    const popover = page.getByRole("dialog", { name: "Medium risk" });
    await expect(popover).toBeVisible();
    expect(
      await popover.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await page.keyboard.press("Tab");
    await expect(popover.getByRole("link")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expectFocusReturned(page, trigger);
  });

  test("the menu: arrow keys, Home and End move, disabled items are skipped, Enter chooses", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const scope = demo(page, "menu");
    const trigger = scope.getByRole("button", { name: "Actions" });
    const item = (name: string) => page.getByRole("menuitem", { name });

    await trigger.focus();
    await page.keyboard.press("Enter");
    // Named by its button, which React Aria links to it.
    const menu = page.getByRole("menu", { name: "Actions" });
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(item("Edit")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(item("Duplicate")).toBeFocused();
    // Archive is disabled: announced as unavailable, skipped by the arrows.
    await expect(item("Archive")).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("ArrowDown");
    await expect(item("Delete listing")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(item("Edit")).toBeFocused();
    await page.keyboard.press("End");
    await expect(item("Delete listing")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(item("Duplicate")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(scope.locator("output")).toHaveAttribute(
      "data-chosen",
      "duplicate",
    );
    await expectFocusReturned(page, trigger);

    // ArrowUp on the button opens the menu at its last item; Escape closes
    // it without choosing.
    await page.keyboard.press("ArrowUp");
    await expect(item("Delete listing")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expectFocusReturned(page, trigger);
    await expect(scope.locator("output")).toHaveAttribute(
      "data-chosen",
      "duplicate",
    );
    expect(errors).toEqual([]);
  });

  test("a tooltip shows on keyboard focus, describes its button, and hides on Escape", async ({
    page,
  }) => {
    await openGallery(page);
    const trigger = demo(page, "tooltip").getByRole("button", {
      name: "Download",
    });
    await tabTo(page, trigger);
    const tooltip = page.getByRole("tooltip", {
      name: "A signed link that works for 10 minutes",
    });
    await expect(tooltip).toHaveText("A signed link that works for 10 minutes");
    await expect(trigger).toHaveAccessibleDescription(
      "A signed link that works for 10 minutes",
    );
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await expect(trigger).toBeFocused();
    // Moving on hides it too.
    await tabTo(page, trigger);
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(tooltip).toBeHidden();
    // The next button's tooltip shows in its place.
    await expect(page.getByRole("tooltip")).toHaveText(STRESS_NAMES.unbroken);
  });

  test("toasts: announced, at most three, success and info close on time and errors stay", async ({
    page,
  }) => {
    // A clock the test can move forward; it runs at normal speed otherwise.
    await page.clock.install();
    const { errors } = await openGallery(page);
    const buttons = demo(page, "toasts");
    const show = (name: string) =>
      pressWithKeyboard(buttons.getByRole("button", { name }));
    const region = toastRegion(page);
    const toasts = region.getByRole("alertdialog");
    const success = "Listing submitted for review";

    await show("Show success");
    await expect(region).toHaveAttribute("data-layout", "toast");
    // The text is in an alert live region, so screen readers announce it.
    await expect(region.getByRole("alert")).toContainText(success);
    await show("Show error");
    await show("Show info");
    await show("Show a long toast");
    // At most three, newest first; the success toast waits out of view.
    await expect(toasts).toHaveCount(3);
    await expect(toasts.first()).toContainText(STRESS_NAMES.unbroken);
    await expect(region).not.toContainText(success);

    // The info toasts close once their time is up.
    await page.clock.fastForward(TOAST_TIMEOUT_MS - 1000);
    await expect(region).toContainText("Scan started");
    await page.clock.fastForward(1100);
    await expect(region).not.toContainText("Scan started");
    await expect(region).not.toContainText(STRESS_NAMES.unbroken);

    // The success toast's time stopped while it waited: back in view, it
    // stays for most of its time again before it closes.
    await expect(region).toContainText(success);
    await page.clock.fastForward(TOAST_TIMEOUT_MS - 2000);
    await expect(region).toContainText(success);
    await page.clock.fastForward(2100);
    await expect(region).not.toContainText(success);

    // The error stays until closed.
    await page.clock.fastForward(60_000);
    await expect(toasts).toHaveCount(1);
    await expect(toasts).toContainText("Payout failed");
    await dismissAllToasts(page);
    expect(errors).toEqual([]);
  });

  test("toasts pause while the keyboard is in them", async ({ page }) => {
    await page.clock.install();
    await openGallery(page);
    const showSuccess = demo(page, "toasts").getByRole("button", {
      name: "Show success",
    });
    await pressWithKeyboard(showSuccess);
    const toast = toastRegion(page).getByRole("alertdialog");
    await toast.focus();
    await page.clock.fastForward(TOAST_TIMEOUT_MS * 2);
    await expect(toast).toBeVisible();
    // Back on the page, the time runs again.
    await showSuccess.focus();
    await page.clock.fastForward(TOAST_TIMEOUT_MS + 100);
    await expect(toastRegion(page)).toHaveCount(0);
  });

  for (const name of ["dialog", "long-dialog", "sheet", "long-sheet"]) {
    test(`${name}: stays clear of three toasts`, async ({ page }) => {
      const { errors } = await openGallery(page);
      const showError = demo(page, "toasts").getByRole("button", {
        name: "Show error",
      });
      for (let count = 0; count < 3; count++) {
        await pressWithKeyboard(showError);
      }
      await expect(toastRegion(page).getByRole("alertdialog")).toHaveCount(3);
      await expectLayoutSafe(page);

      const overlay = overlayCase(name);
      const opened = await overlay.open(page);
      // The dialog and toast rules: no toast over the dialog's controls,
      // the dialog inside the screen.
      await expectLayoutSafe(page);
      const [panel, region] = await Promise.all([
        opened.evaluate(
          (element) =>
            element
              .closest('[data-layout="dialog"]')
              ?.getBoundingClientRect()
              .toJSON() as DOMRect,
        ),
        toastRegion(page).evaluate(
          (element) => element.getBoundingClientRect().toJSON() as DOMRect,
        ),
      ]);
      const apart =
        panel.bottom <= region.top ||
        panel.top >= region.bottom ||
        panel.right <= region.left ||
        panel.left >= region.right;
      expect(apart, JSON.stringify({ panel, region })).toBe(true);
      await overlay.close(page, opened);
      await dismissAllToasts(page);
      expect(errors).toEqual([]);
    });
  }

  test("Tab scrolls a control out from under the toasts", async ({ page }) => {
    await openGallery(page);
    const showError = demo(page, "toasts").getByRole("button", {
      name: "Show error",
    });
    for (let count = 0; count < 3; count++) {
      await pressWithKeyboard(showError);
    }
    await expect(toastRegion(page).getByRole("alertdialog")).toHaveCount(3);

    // A control the toasts can cover: the last one in the gallery that the
    // page can scroll under them (its middle level with them, from either
    // side). Scroll it there, focus the control before it without
    // scrolling, and Tab onto it.
    const placed = await page
      .locator("#components")
      .evaluate((components, selector) => {
        const region = document
          .querySelector('[data-layout="toast"]')
          ?.getBoundingClientRect();
        if (region === undefined) throw new Error("no toast region");
        const covered = (control: HTMLElement) => {
          const box = control.getBoundingClientRect();
          const hit = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return hit !== null && !control.contains(hit);
        };
        const controls = [
          ...components.querySelectorAll<HTMLElement>(selector),
        ];
        for (let index = controls.length - 1; index > 0; index--) {
          const target = controls[index];
          const previous = controls[index - 1];
          if (target === undefined || previous === undefined) continue;
          const box = target.getBoundingClientRect();
          const middle = box.left + box.width / 2;
          if (middle <= region.left || middle >= region.right) continue;
          window.scrollBy({
            top: box.top + box.height / 2 - (region.top + region.height / 2),
            behavior: "instant",
          });
          if (!covered(target)) continue;
          previous.focus({ preventScroll: true });
          target.dataset.underToasts = "";
          return true;
        }
        // None: then no control sits level with the toasts at all.
        return controls.some((control) => {
          const box = control.getBoundingClientRect();
          const middle = box.left + box.width / 2;
          return middle > region.left && middle < region.right;
        })
          ? "none could be covered"
          : false;
      }, INTERACTIVE);
    // At 1024 and 1920 px the toasts sit beside the gallery's content.
    expect(placed).not.toBe("none could be covered");
    if (placed === false) return;

    await page.keyboard.press("Tab");
    const target = page.locator("[data-under-toasts]");
    await expect(target).toBeFocused();
    expect(
      await target.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return element.contains(hit);
      }),
    ).toBe(true);
  });

  test("an open dialog locks the page's scrolling without moving it", async ({
    page,
  }) => {
    await openGallery(page);
    const trigger = demo(page, "dialog").getByRole("button");
    await trigger.scrollIntoViewIfNeeded();
    // Where the page's content sits: the scroll position and both theme
    // columns' edges. At the desktop widths the scroll bar disappears with
    // the lock; React Aria keeps its gutter so nothing moves sideways.
    const measure = () =>
      page.evaluate(() => ({
        scrollY: window.scrollY,
        columns: [...document.querySelectorAll('[data-demo="dialog"]')].map(
          (element) => {
            const { left, right, top } = element.getBoundingClientRect();
            return { left, right, top };
          },
        ),
      }));
    const before = await measure();
    expect(before.columns).toHaveLength(2);

    const opened = await overlayCase("dialog").open(page);
    expect((await pageState(page)).overflow).toBe("hidden");
    await page.mouse.wheel(0, 600);
    expect(await measure()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(opened).toBeHidden();
    expect((await pageState(page)).overflow).not.toBe("hidden");
  });

  test("overlays move without motion when the user asks for less", async ({
    page,
  }) => {
    await openGallery(page);
    const durations = async () => {
      const opened = await overlayCase("dialog").open(page);
      const result = await opened.evaluate((element) => {
        const panel = element.closest('[data-layout="dialog"]');
        const backdrop = panel?.previousElementSibling;
        return [panel, backdrop].map((box) =>
          box
            ? Number.parseFloat(getComputedStyle(box).transitionDuration)
            : -1,
        );
      });
      await page.keyboard.press("Escape");
      await expect(opened).toBeHidden();
      return result;
    };
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const seconds of await durations()) {
      expect(seconds).toBeGreaterThan(0.05);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const seconds of await durations()) {
      expect(seconds).toBeLessThanOrEqual(0.0001);
    }
  });

  test("every style React Aria adds while overlays are open carries the page's nonce", async ({
    page,
  }) => {
    const { response, errors } = await openGallery(page);
    const nonce = response
      ?.headers()
      ["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    await page.evaluate(() => {
      for (const style of document.querySelectorAll("style")) {
        style.dataset.beforeOverlays = "";
      }
    });
    const added = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("style:not([data-before-overlays])")].map(
          (style) => (style as HTMLStyleElement).nonce,
        ),
      );

    for (const overlay of OVERLAYS) {
      const opened = await overlay.open(page);
      expect(await added(), overlay.demo).not.toContain("");
      await overlay.close(page, opened);
    }
    for (const nonceOfStyle of await added()) {
      expect(nonceOfStyle).toBe(nonce);
    }
    expect(errors).toEqual([]);
  });

  test("on an iPhone, the scroll lock's injected style carries the page's nonce", async ({
    page,
  }) => {
    // React Aria locks scrolling on iOS Safari with a <style> element of its
    // own; pretend to be one so this Chromium takes that path.
    await page.addInitScript(() => {
      const iPhone =
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
      Object.defineProperty(Navigator.prototype, "userAgentData", {
        get: () => undefined,
      });
      Object.defineProperty(Navigator.prototype, "platform", {
        get: () => "iPhone",
      });
      Object.defineProperty(Navigator.prototype, "userAgent", {
        get: () => iPhone,
      });
    });
    const { response, errors } = await openGallery(page);
    const nonce = response
      ?.headers()
      ["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();

    // The nonce of each style element that holds the lock's rule. (Text
    // locators skip what is inside <style>, so this reads it directly.)
    const lockNonces = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("style")]
          .filter((style) =>
            style.textContent.includes("overscroll-behavior: contain"),
          )
          .map((style) => style.nonce),
      );
    expect(await lockNonces()).toEqual([]);
    const opened = await overlayCase("dialog").open(page);
    await expect.poll(lockNonces).toEqual([nonce]);
    await page.keyboard.press("Escape");
    await expect(opened).toBeHidden();
    await expect.poll(lockNonces).toEqual([]);
    expect(errors).toEqual([]);
  });
});
