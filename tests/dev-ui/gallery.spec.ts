import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { TOAST_TIMEOUT_MS } from "../../src/components/ui/toast-queue";
import { THEMES } from "../../src/lib/design-tokens";
import { expectLayoutSafe } from "../e2e/support/layout";
import { applyPseudoLocale } from "../e2e/support/pseudo-locale";
import { RESPONSIVE_TAG } from "../e2e/support/viewports";
import { STRESS_NAMES } from "../fixtures/stress-content";

// The UI primitives in the /dev/ui gallery (P0-12a to P0-12d, D-027 to
// D-030), at each of the six test widths: axe finds no WCAG 2.1 or 2.2 A
// and AA violations in either theme, the layout check passes (also with
// every text 35% longer), the keyboard reaches every control in order with
// a visible focus ring, Enter and Space press buttons, a loading button
// ignores presses, and touch targets are big enough. The form controls also
// work from the keyboard (arrow keys in RadioGroup, Select, Combobox and
// Slider; Space in Checkbox and Switch), tie their help text and errors to
// the control with `aria-describedby`, check a field when it loses focus,
// and move focus to the first field with an error on submit. The gallery
// shows each component in the light and the dark theme side by side, so
// every run covers both.

const GALLERY = "/dev/ui";

/** The WCAG A and AA rules axe checks: 2.0, 2.1 and 2.2 (.claude/rules/ui.md asks for 2.2 AA). */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Candidates for the controls the keyboard must reach; markTabStops() picks the tab stops among them. */
const INTERACTIVE =
  "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** The attribute markTabStops() sets, numbering the tab stops in document order. */
const TAB_STOP = "data-tab-stop";

/**
 * Numbers every tab stop in the component sections, in document order,
 * and returns how many there are. Not a tab stop: a control taken out of
 * the tab order (`tabindex="-1"`, such as a Combobox's list button or the
 * native select React Aria keeps for a Select's form value), a hidden
 * input, a disabled control (a disabled Slider thumb keeps its
 * `tabindex`), a control that isn't rendered (the file input FileUpload
 * opens with its button), every radio in a group but one: the checked
 * one, or the first that is enabled, as browsers do (a group is the radios
 * with one name in one form), and everything inside a grid (a Table): the
 * grid is one stop, which hands focus to a row or cell inside it, and React
 * Aria takes Tab past the rest of it (D-030).
 */
async function markTabStops(page: Page): Promise<number> {
  return page.locator("#components").evaluate(
    (components, { selector, attribute }) => {
      const isTabStop = (control: HTMLElement) => {
        if (control.tabIndex < 0 || control.matches(":disabled")) return false;
        if (control instanceof HTMLInputElement && control.type === "hidden") {
          return false;
        }
        if (!control.checkVisibility()) return false;
        if (control.parentElement?.closest('[role="grid"]')) return false;
        if (control instanceof HTMLInputElement && control.type === "radio") {
          const group = [
            ...document.querySelectorAll<HTMLInputElement>(
              `input[type="radio"][name="${CSS.escape(control.name)}"]`,
            ),
          ].filter((radio) => radio.form === control.form && !radio.disabled);
          return control === (group.find((radio) => radio.checked) ?? group[0]);
        }
        return true;
      };
      const stops = [
        ...components.querySelectorAll<HTMLElement>(selector),
      ].filter(isTabStop);
      stops.forEach((control, index) =>
        control.setAttribute(attribute, String(index)),
      );
      return stops.length;
    },
    { selector: INTERACTIVE, attribute: TAB_STOP },
  );
}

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
 * Fails with every WCAG A and AA violation axe finds on the page as it is
 * now, except the rules named in `skipRules`, each of which a caller must
 * explain.
 */
async function expectNoAxeViolations(
  page: Page,
  skipRules: readonly string[] = [],
) {
  const results = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .disableRules([...skipRules])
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

    // Number the tab stops in document order, then start tabbing from a
    // button placed just before the components.
    const expected = await markTabStops(page);
    expect(expected).toBeGreaterThan(40);
    await page.locator("#components").evaluate((components) => {
      const start = document.createElement("button");
      start.id = "keyboard-start";
      start.textContent = "Start";
      components.before(start);
    });
    await page.locator("#keyboard-start").focus();

    const reached: number[] = [];
    const missingRing: string[] = [];
    for (let press = 0; press < expected * 2; press++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate((attribute) => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement)) return null;
        if (!element.closest("#components")) return { outside: true } as const;
        // A native control hidden inside a custom one (a Checkbox's box, a
        // Slider's thumb) leaves the ring to the visible part around it,
        // which React Aria marks with data-focus-visible.
        const hidden = [element, element.parentElement].some((node) => {
          const box = node?.getBoundingClientRect();
          return box !== undefined && (box.width <= 1 || box.height <= 1);
        });
        const ringElement = hidden
          ? element.parentElement?.closest("[data-focus-visible]")
          : element;
        const style = ringElement ? getComputedStyle(ringElement) : null;
        // A grid hands focus to a row or a cell inside it; the stop is the
        // grid's.
        const stop = element.closest(`[${attribute}]`);
        return {
          outside: false,
          index: Number(stop?.getAttribute(attribute) ?? -1),
          label: `${element.tagName.toLowerCase()} "${(element.getAttribute("aria-label") ?? element.textContent ?? "").slice(0, 40)}"`,
          ring:
            element.matches(":focus-visible") &&
            style !== null &&
            style.outlineStyle === "solid" &&
            Number.parseFloat(style.outlineWidth) >= 2,
        } as const;
      }, TAB_STOP);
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
    expect(await markTabStops(page)).toBeGreaterThan(40);
    const problems = await page
      .locator("#components")
      .evaluate((components, attribute) => {
        const touch = matchMedia("(pointer: coarse)").matches;
        const tiny = (node: Element | null) => {
          const box = node?.getBoundingClientRect();
          return box !== undefined && (box.width <= 1 || box.height <= 1);
        };
        return [
          ...components.querySelectorAll<HTMLElement>(`[${attribute}]`),
        ].flatMap((control) => {
          // Links inside a sentence are exempt (WCAG 2.5.8).
          if (getComputedStyle(control).display === "inline") return [];
          // A visually hidden native control (inside a Checkbox, a Slider
          // thumb, a drop zone) is pressed through the visible part around
          // it: the nearest box above it that shows something.
          let target: Element | null = control;
          if (tiny(control) || tiny(control.parentElement)) {
            target = control.parentElement;
            while (target !== null && tiny(target)) {
              target = target.parentElement;
            }
          }
          const { width, height } = (target ?? control).getBoundingClientRect();
          const minimum = touch && control.tagName === "BUTTON" ? 44 : 24;
          return width + 0.5 >= minimum && height + 0.5 >= minimum
            ? []
            : [
                `${control.tagName.toLowerCase()} "${(control.getAttribute("aria-label") ?? control.textContent ?? "").slice(0, 40)}" is ${Math.round(width)} × ${Math.round(height)} px, under ${minimum} px`,
              ];
        });
      }, TAB_STOP);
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

/** One overlay demo, in the light-theme column. */
function overlayDemo(page: Page, name: string): Locator {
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
      await overlayDemo(page, demoName)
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
        overlayDemo(page, demoName).getByRole("button", { name: button }),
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
      const toasts = overlayDemo(page, "toasts");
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
      const trigger = overlayDemo(page, name).getByRole("button");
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
    const trigger = overlayDemo(page, "dialog").getByRole("button", {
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
    const trigger = overlayDemo(page, "popover").getByRole("button");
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
    const scope = overlayDemo(page, "menu");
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
    const trigger = overlayDemo(page, "tooltip").getByRole("button", {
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
    const buttons = overlayDemo(page, "toasts");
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
    const showSuccess = overlayDemo(page, "toasts").getByRole("button", {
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
      const showError = overlayDemo(page, "toasts").getByRole("button", {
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
    const showError = overlayDemo(page, "toasts").getByRole("button", {
      name: "Show error",
    });
    for (let count = 0; count < 3; count++) {
      await pressWithKeyboard(showError);
    }
    await expect(toastRegion(page).getByRole("alertdialog")).toHaveCount(3);

    // A control the toasts can cover: the last tab stop in the gallery that
    // the page can scroll under them (its middle level with them, from
    // either side). Scroll it there, focus the tab stop before it without
    // scrolling, and Tab onto it. Tab stops, not every focusable element:
    // a Select keeps a native select out of the tab order, and a Checkbox
    // or Slider draws its control beside a visually hidden input.
    await markTabStops(page);
    const placed = await page
      .locator("#components")
      .evaluate((components, selector) => {
        const region = document
          .querySelector('[data-layout="toast"]')
          ?.getBoundingClientRect();
        if (region === undefined) throw new Error("no toast region");
        // Covered: the toasts, not the control or what draws it, are on
        // top at its middle.
        const covered = (control: HTMLElement) => {
          const box = control.getBoundingClientRect();
          const hit = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          );
          return hit?.closest('[data-layout="toast"]') != null;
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
      }, `[${TAB_STOP}]`);
    // Where the toasts sit beside the gallery's content, nothing to check.
    expect(placed).not.toBe("none could be covered");
    if (placed === false) return;

    await page.keyboard.press("Tab");
    const target = page.locator("[data-under-toasts]");
    await expect(target).toBeFocused();
    // Now clear of the toasts, and on screen.
    expect(
      await target.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return hit !== null && hit.closest('[data-layout="toast"]') === null;
      }),
    ).toBe(true);
  });

  test("an open dialog locks the page's scrolling without moving it", async ({
    page,
  }) => {
    await openGallery(page);
    const trigger = overlayDemo(page, "dialog").getByRole("button");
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

/** The sections that show the form controls (P0-12b). */
const FORM_SECTIONS = [
  "#component-input",
  "#component-textarea",
  "#component-select",
  "#component-combobox",
  "#component-checkbox",
  "#component-radiogroup",
  "#component-switch",
  "#component-slider",
  "#component-fileupload",
  "#component-formfield-and-form-errors",
];

/** One demo in a form section, in the light theme. */
function demo(page: Page, section: string, name: string) {
  return page.locator(`${section} [data-theme="light"] [data-demo="${name}"]`);
}

/**
 * Waits until a scroll that focusing started has happened. Focusing a
 * field scrolls it into view, and the scroll event arrives a frame later;
 * a Combobox's list, which closes when the page scrolls under it, would
 * otherwise close as soon as a key opened it.
 */
async function afterScroll(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/** The texts of the elements the focused element's `aria-describedby` points to. */
async function focusedDescriptions(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (document.activeElement?.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? ""),
  );
}

test.describe("/dev/ui form controls", { tag: RESPONSIVE_TAG }, () => {
  test("every field has a visible label, and its help text and errors are tied to it", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const problems = await page.evaluate((sections) => {
      const found: string[] = [];
      const shows = (element: Element | null) => {
        if (!(element instanceof HTMLElement)) return false;
        const box = element.getBoundingClientRect();
        return (
          element.checkVisibility() &&
          box.width > 1 &&
          box.height > 1 &&
          (element.textContent ?? "").trim() !== ""
        );
      };
      const describe = (element: Element) =>
        `${element.tagName.toLowerCase()} in ${element.closest("section")?.id} "${(element.textContent ?? "").trim().slice(0, 40)}"`;
      const ids = (element: Element, name: string) =>
        (element.getAttribute(name) ?? "").split(" ").filter(Boolean);

      for (const section of sections.map((selector) =>
        document.querySelector(selector),
      )) {
        if (section === null) {
          found.push("a form section is missing");
          continue;
        }
        // Every reference points to an element that exists.
        for (const element of section.querySelectorAll(
          "[aria-describedby], [aria-labelledby]",
        )) {
          for (const name of ["aria-describedby", "aria-labelledby"]) {
            for (const id of ids(element, name)) {
              if (document.getElementById(id) === null) {
                found.push(
                  `${describe(element)}: ${name} names a missing #${id}`,
                );
              }
            }
          }
        }
        // Every field the keyboard reaches has a label that shows: a
        // <label> or an aria-labelledby element other than itself.
        const fields = section.querySelectorAll<HTMLElement>(
          'input:not([type="hidden"]):not([type="file"]), textarea, button[aria-haspopup="listbox"]:not([tabindex="-1"]), [role="radiogroup"]',
        );
        for (const field of fields) {
          const labels: (Element | null)[] = [
            ...(field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement
              ? [...(field.labels ?? [])]
              : []),
            ...ids(field, "aria-labelledby")
              .filter((id) => id !== field.id)
              .map((id) => document.getElementById(id)),
          ];
          if (!labels.some(shows)) {
            found.push(`${describe(field)} has no visible label`);
          }
        }
        // Every help text, error and character count is read with its field.
        const described = new Set(
          [...section.querySelectorAll("[aria-describedby]")].flatMap(
            (element) => ids(element, "aria-describedby"),
          ),
        );
        for (const message of section.querySelectorAll(
          '[slot="description"], [slot="errorMessage"], .tabular-nums[id]',
        )) {
          if (!described.has(message.id)) {
            found.push(`${describe(message)} is tied to no field`);
          }
        }
        // An invalid field points to its error, which has an icon and text.
        for (const field of section.querySelectorAll('[aria-invalid="true"]')) {
          const error = ids(field, "aria-describedby")
            .map((id) => document.getElementById(id))
            .find(
              (element) => element?.getAttribute("slot") === "errorMessage",
            );
          if (!error || !error.querySelector("svg") || !shows(error)) {
            found.push(`${describe(field)} is invalid without a shown error`);
          }
        }
      }
      return found;
    }, FORM_SECTIONS);
    expect(problems).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("the arrow keys choose an option in a RadioGroup", async ({ page }) => {
    await openGallery(page);
    const group = demo(page, "#component-radiogroup", "radio-empty");
    const free = group.getByRole("radio", { name: "Free" });
    const once = group.getByRole("radio", { name: "One-time payment" });
    const monthly = group.getByRole("radio", { name: "Monthly subscription" });

    await free.focus();
    await page.keyboard.press("ArrowDown");
    await expect(once).toBeFocused();
    await expect(once).toBeChecked();
    // The option's own help text, then the group's.
    expect(await focusedDescriptions(page)).toEqual([
      "Buyers pay once and get updates for a year.",
      "You can change it before the first sale.",
    ]);
    await page.keyboard.press("ArrowRight");
    await expect(monthly).toBeChecked();
    await page.keyboard.press("ArrowUp");
    await expect(once).toBeChecked();
    await expect(monthly).not.toBeChecked();
    await page.keyboard.press("ArrowLeft");
    await expect(free).toBeFocused();
    await expect(free).toBeChecked();
  });

  test("the arrow keys and Enter choose an option in a Select", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const select = demo(page, "#component-select", "select-filled");
    const trigger = select.getByRole("button", { name: /License/ });
    await expect(trigger).toContainText("Apache 2.0");

    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    const list = page.getByRole("listbox");
    await expect(list).toBeVisible();
    // The list opens on the chosen option, and skips a disabled one.
    await expect(
      list.getByRole("option", { name: "Apache 2.0" }),
    ).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(
      list.getByRole("option", { name: "Commercial, one seat" }),
    ).toBeFocused();
    await page.keyboard.press("End");
    await expect(
      list.getByRole("option", { name: "Commercial, up to 25 seats" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(list).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toContainText("Commercial, up to 25 seats");

    // Escape closes the list and keeps the choice.
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
    await expect(trigger).toContainText("Commercial, up to 25 seats");
    expect(errors).toEqual([]);
  });

  test("a Combobox filters the long list as you type and the arrow keys and Enter choose", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const combobox = demo(page, "#component-combobox", "combobox-empty");
    const input = combobox.getByRole("combobox", { name: "Department" });

    await input.focus();
    await afterScroll(page);
    // Down arrow opens every department.
    await page.keyboard.press("ArrowDown");
    const list = page.getByRole("listbox");
    await expect(list.getByRole("option")).toHaveCount(41);
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();

    await page.keyboard.type("dev");
    await expect(list.getByRole("option")).toHaveText([
      "Game development",
      "Web development",
      "Mobile development",
      "DevOps and cloud",
    ]);
    // The list is announced as the input's options; focus stays in the
    // input, and the highlighted option is its active descendant.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(input).toBeFocused();
    const active = await input.getAttribute("aria-activedescendant");
    expect(active).toBeTruthy();
    await expect(page.locator(`[id="${active}"]`)).toHaveText(
      "Web development",
    );
    await page.keyboard.press("Enter");
    await expect(list).toBeHidden();
    await expect(input).toHaveValue("Web development");

    // No match: the list says so instead of disappearing.
    await input.fill("");
    await page.keyboard.type("zzz");
    await expect(page.getByRole("listbox")).toContainText(
      "No departments match.",
    );
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  });

  test("an open Select or Combobox list sits on the dropdown layer and passes axe and the layout check", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const dropdown = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--z-index-dropdown")
        .trim(),
    );
    const cases = [
      {
        name: "Select",
        control: demo(page, "#component-select", "select-filled").getByRole(
          "button",
          { name: /License/ },
        ),
        // A Select's list is modal: a fixed, full-screen element under it
        // catches clicks outside, so its container declares the layer.
        modal: true,
        skipRules: [],
        closeKey: "Escape",
      },
      {
        name: "Combobox",
        control: demo(page, "#component-combobox", "combobox-empty").getByRole(
          "combobox",
          { name: "Department" },
        ),
        modal: false,
        // While its list is open, React Aria hides the rest of the page
        // from screen readers with `aria-hidden` (not `inert`, as focus
        // stays in the field), so axe finds focusable content inside it.
        // Nothing there can take focus while the list is open: Tab closes
        // the list first, which shows the page again (checked below).
        skipRules: ["aria-hidden-focus"],
        closeKey: "Tab",
      },
    ];
    for (const { name, control, modal, skipRules, closeKey } of cases) {
      await control.focus();
      // Focusing scrolls the field into view; a Combobox's list closes when
      // the page scrolls under it, so let that scroll happen first.
      await afterScroll(page);
      await page.keyboard.press("ArrowDown");
      const list = page.getByRole("listbox");
      await expect(list, name).toBeVisible();
      const layer = await list.evaluate((element) => {
        const popover = element.closest("[data-trigger]");
        return {
          zIndex: popover ? getComputedStyle(popover).zIndex : null,
          inLayer: element.closest('[data-layout="dialog"]') !== null,
        };
      });
      expect(layer.zIndex, name).toBe(dropdown);
      expect(layer.inLayer, name).toBe(modal);
      await expectNoAxeViolations(page, skipRules);
      await expectLayoutSafe(page);
      await page.keyboard.press(closeKey);
      await expect(list, name).toBeHidden();
      // Closed, the page is shown to screen readers again.
      await expect(page.locator("[aria-hidden='true'] :focus")).toHaveCount(0);
      await expectNoAxeViolations(page);
    }
    expect(errors).toEqual([]);
  });

  test("the arrow, Page and Home and End keys move a price Slider in whole cents, read out as prices", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const slider = demo(page, "#component-slider", "slider-empty");
    const low = slider.getByRole("slider", { name: "Lowest price" });
    const high = slider.getByRole("slider", { name: "Highest price" });
    await expect(low).toHaveAttribute("aria-valuetext", "$0.00");
    await expect(high).toHaveAttribute("aria-valuetext", "$1,000.00");

    await low.focus();
    await page.keyboard.press("ArrowRight");
    await expect(low).toHaveAttribute("aria-valuetext", "$1.00");
    await expect(low).toHaveValue("100");
    await expect(slider).toContainText("$1.00 – $1,000.00");
    await page.keyboard.press("ArrowUp");
    await expect(low).toHaveAttribute("aria-valuetext", "$2.00");
    await page.keyboard.press("PageUp");
    await expect(low).toHaveValue("10200");
    await expect(low).toHaveAttribute("aria-valuetext", "$102.00");
    await page.keyboard.press("ArrowLeft");
    await expect(low).toHaveAttribute("aria-valuetext", "$101.00");
    // The thumbs never cross: End takes the low thumb up to the high one.
    await page.keyboard.press("End");
    await expect(low).toHaveAttribute("aria-valuetext", "$1,000.00");
    await page.keyboard.press("Home");
    await expect(low).toHaveAttribute("aria-valuetext", "$0.00");

    await high.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(high).toHaveAttribute("aria-valuetext", "$999.00");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("PageDown");
    await expect(high).toHaveAttribute("aria-valuetext", "$898.00");
    await expect(slider).toContainText("$0.00 – $898.00");
    expect(await focusedDescriptions(page)).toEqual([
      "Filters the results as you move the handles.",
    ]);
    expect(errors).toEqual([]);
  });

  test("Space toggles a Checkbox and a Switch", async ({ page }) => {
    await openGallery(page);
    const checkbox = demo(
      page,
      "#component-checkbox",
      "checkbox-empty",
    ).getByRole("checkbox");
    const toggle = demo(page, "#component-switch", "switch-off").getByRole(
      "switch",
    );

    for (const control of [checkbox, toggle]) {
      await control.focus();
      await expect(control).not.toBeChecked();
      await page.keyboard.press("Space");
      await expect(control).toBeChecked();
      await expect(control).toBeFocused();
      await page.keyboard.press("Space");
      await expect(control).not.toBeChecked();
    }
  });

  test("a field shows its error when it loses focus, not while you type", async ({
    page,
  }) => {
    await openGallery(page);
    const field = demo(page, "#component-input", "blur-validation");
    const email = field.getByRole("textbox", { name: "Contact email" });
    const error = field.getByText(
      "Enter an email address like name@example.com.",
    );

    await email.focus();
    await page.keyboard.type("not-an-email");
    await expect(error).toBeHidden();
    await expect(email).not.toHaveAttribute("aria-invalid", "true");

    await page.keyboard.press("Tab");
    await expect(error).toBeVisible();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await email.focus();
    expect(await focusedDescriptions(page)).toEqual([
      "Enter an email address like name@example.com.",
    ]);
    // What was typed stays.
    await expect(email).toHaveValue("not-an-email");

    await email.fill("name@example.com");
    await page.keyboard.press("Tab");
    await expect(error).toBeHidden();
    await expect(email).not.toHaveAttribute("aria-invalid", "true");
  });

  test("submitting moves focus to the first field with an error; a server error keeps what was typed", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const form = page.locator(
      '#component-formfield-and-form-errors [data-theme="light"] [data-demo="submit-form"]',
    );
    const name = form.getByRole("textbox", { name: "Listing name" });
    const summary = form.getByRole("textbox", { name: "Summary" });
    const department = form.getByRole("combobox", { name: "Department" });
    const license = form.getByRole("button", { name: /License/ });
    const free = form.getByRole("radio", { name: "Free" });
    const attestation = form.getByRole("checkbox", {
      name: "I own this content or have the right to sell it",
    });
    const submit = form.getByRole("button", { name: "Submit for review" });

    const submitWithKeyboard = async () => {
      await submit.focus();
      await page.keyboard.press("Enter");
    };

    // Empty: every error shows, and focus goes to the first field.
    await submitWithKeyboard();
    await expect(name).toBeFocused();
    for (const text of [
      "Enter a name for the listing.",
      "Write a short summary.",
      "Choose a department.",
      "Choose a license.",
      "Choose how buyers pay.",
      "Confirm you can sell this.",
    ]) {
      await expect(form.getByText(text)).toBeVisible();
    }
    expect(await focusedDescriptions(page)).toContain(
      "Enter a name for the listing.",
    );

    // Fix one field at a time: focus moves on to the next one with an error.
    await page.keyboard.type("Invoice Parser");
    await submitWithKeyboard();
    await expect(summary).toBeFocused();
    await expect(form.getByText("Enter a name for the listing.")).toBeHidden();

    await page.keyboard.type("Reads invoices and posts the totals.");
    await submitWithKeyboard();
    await expect(department).toBeFocused();

    await afterScroll(page);
    await page.keyboard.type("Finance");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(department).toHaveValue("Finance and accounting");
    await submitWithKeyboard();
    await expect(license).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(license).toContainText("MIT");
    await submitWithKeyboard();
    await expect(free).toBeFocused();

    await page.keyboard.press("Space");
    await expect(free).toBeChecked();
    await submitWithKeyboard();
    await expect(attestation).toBeFocused();

    await page.keyboard.press("Space");
    await submitWithKeyboard();

    // The pretend server turns the name away: the error shows on the name,
    // focus moves there, and nothing typed is lost.
    await expect(
      form.getByText(
        "A listing with this name already exists. Choose another name.",
      ),
    ).toBeVisible();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    expect(await focusedDescriptions(page)).toContain(
      "A listing with this name already exists. Choose another name.",
    );
    await expect(name).toHaveValue("Invoice Parser");
    await expect(summary).toHaveValue("Reads invoices and posts the totals.");
    await expect(department).toHaveValue("Finance and accounting");
    await expect(license).toContainText("MIT");
    await expect(free).toBeChecked();
    await expect(attestation).toBeChecked();

    // The server's error stays while the name is edited, like any other
    // error, and clears when the name loses focus; then the form goes
    // through.
    await page.keyboard.press("End");
    await page.keyboard.type(" Pro");
    await page.keyboard.press("Tab");
    await expect(name).not.toHaveAttribute("aria-invalid", "true");
    await expect(
      form.getByText(
        "A listing with this name already exists. Choose another name.",
      ),
    ).toBeHidden();
    await submitWithKeyboard();
    await expect(form.getByRole("status")).toHaveText("Submitted for review.");
    expect(errors).toEqual([]);
  });

  test("FileUpload turns away a wrong file with a clear error, lists the rest, and keeps focus when one is removed", async ({
    page,
  }) => {
    const { errors } = await openGallery(page);
    const upload = demo(page, "#component-fileupload", "file-upload");
    const choose = upload.getByRole("button", { name: "Choose files" });
    const picker = upload.locator('input[type="file"]');
    const alert = upload.getByRole("alert");
    const added = upload.getByRole("list", { name: "Added files" });

    await expect(picker).toHaveAttribute(
      "accept",
      ".zip,.tar.gz,application/zip",
    );
    await choose.focus();
    expect(await focusedDescriptions(page)).toEqual([
      "ZIP or TAR.GZ, up to 500 MB each, at most 3 files",
    ]);

    await picker.setInputFiles([
      {
        name: "notes.exe",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("x"),
      },
      {
        name: "site.zip",
        mimeType: "application/zip",
        buffer: Buffer.from("zip"),
      },
    ]);
    await expect(alert).toHaveText("notes.exe isn't a ZIP or TAR.GZ file.");
    await expect(alert.locator("svg")).toHaveCount(1);
    await expect(added.getByRole("listitem")).toHaveCount(1);
    await expect(added).toContainText("site.zip");
    await expect(added).toContainText("3 byte");
    // The button that adds files is described by the rejection too.
    await choose.focus();
    expect(await focusedDescriptions(page)).toContain(
      "notes.exe isn't a ZIP or TAR.GZ file.",
    );

    // One file more than the limit allows is turned away. (Size checks are
    // in the unit tests: a 500 MB file is too big to make here.)
    await picker.setInputFiles([
      {
        name: "a.tar.gz",
        mimeType: "application/gzip",
        buffer: Buffer.from("a"),
      },
      { name: "b.zip", mimeType: "application/zip", buffer: Buffer.from("b") },
      { name: "c.zip", mimeType: "application/zip", buffer: Buffer.from("c") },
    ]);
    await expect(alert).toHaveText(
      "c.zip wasn't added: a listing has at most 3 files.",
    );
    await expect(added.getByRole("listitem")).toHaveCount(3);

    // Removing a file with the keyboard moves focus to the button that adds files.
    const remove = added.getByRole("button", { name: "Remove site.zip" });
    await remove.focus();
    await page.keyboard.press("Enter");
    await expect(added.getByRole("listitem")).toHaveCount(2);
    await expect(choose).toBeFocused();

    // Dropping files works like picking them. A drag made in the page has
    // no file system entries, which React Aria reads to tell files from
    // folders, so the test gives each item the entry a real file has.
    await upload
      .locator("div[data-rac]", { hasText: "Drag files here, or" })
      .evaluate((zone) => {
        DataTransferItem.prototype.webkitGetAsEntry = function () {
          return { isFile: true, isDirectory: false } as FileSystemEntry;
        };
        const data = new DataTransfer();
        data.effectAllowed = "all";
        data.items.add(new File(["x"], "photo.png", { type: "image/png" }));
        data.items.add(
          new File(["zip"], "dropped.zip", { type: "application/zip" }),
        );
        for (const type of ["dragenter", "dragover", "drop"]) {
          zone.dispatchEvent(
            new DragEvent(type, {
              bubbles: true,
              cancelable: true,
              dataTransfer: data,
            }),
          );
        }
      });
    await expect(alert).toHaveText("photo.png isn't a ZIP or TAR.GZ file.");
    await expect(added.getByRole("listitem")).toHaveCount(3);
    await expect(added).toContainText("dropped.zip");
    expect(errors).toEqual([]);
  });
});

// Tabs, Accordion, Table, Stepper and CodeBlock (P0-12d, D-030). Each is
// tested from its demo in the light-theme column; axe and the layout check
// above cover both themes. A wide Table and a long CodeBlock scroll
// sideways inside a named, focusable `data-layout="scroller"` region,
// never the page.

/** One demo in a P0-12d section, in the light theme. */
function dataDemo(page: Page, section: string, name: string): Locator {
  return page.locator(
    `#component-${section} [data-theme="light"] [data-demo="${name}"]`,
  );
}

/** Whether the page itself scrolls sideways (it never may). */
async function pageScrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth >
        document.documentElement.clientWidth || window.scrollX !== 0,
  );
}

test.describe(
  "/dev/ui tabs, accordion, table, stepper and code block",
  {
    tag: RESPONSIVE_TAG,
  },
  () => {
    test("the arrow keys, Home and End move between tabs and show each one", async ({
      page,
    }) => {
      const { errors } = await openGallery(page);
      const tabs = dataDemo(page, "tabs", "tabs");
      const tab = (name: string) =>
        tabs.getByRole("tab", { name, exact: true });
      const panel = tabs.getByRole("tabpanel");

      await tabTo(page, tab("All"));
      await expect(tab("All")).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("ArrowRight");
      await expect(tab("Downloads")).toBeFocused();
      await expect(tab("Downloads")).toHaveAttribute("aria-selected", "true");
      await expect(panel).toHaveText(
        "Files you can download again at any time.",
      );
      await expect(panel).toHaveAccessibleName("Downloads");
      await page.keyboard.press("End");
      await expect(tab("Services")).toBeFocused();
      await expect(tab("Services")).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("ArrowLeft");
      await expect(tab("API keys")).toBeFocused();
      await page.keyboard.press("Home");
      await expect(tab("All")).toBeFocused();
      await expect(tab("All")).toHaveAttribute("aria-selected", "true");
      await expect(tab("Downloads")).toHaveAttribute("aria-selected", "false");
      // The tab list is one stop: Tab leaves it for the panel.
      await page.keyboard.press("Tab");
      await expect(panel).toBeFocused();

      // Many tabs: the arrow keys skip the disabled one and scroll the tab
      // they reach into view inside the list's box, not the page.
      const long = dataDemo(page, "tabs", "long-tabs");
      const questions = long.getByRole("tab", { name: "Questions" });
      const last = long.getByRole("tab", { name: STRESS_NAMES.spaced });
      await tabTo(page, long.getByRole("tab", { name: "Security report" }));
      for (const name of ["Permissions", "Versions", "Reviews", "Questions"]) {
        await page.keyboard.press("ArrowRight");
        await expect(long.getByRole("tab", { name })).toBeFocused();
      }
      await expect(questions).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(last).toBeFocused();
      await expect(last).toHaveAttribute("aria-selected", "true");
      await expect(
        long.getByRole("tab", { name: "Analytics" }),
      ).toHaveAttribute("aria-disabled", "true");
      const shown = await last.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const frame = element.closest('[data-layout="scroller"]');
        const edges = frame?.getBoundingClientRect();
        return {
          scrolled: frame?.scrollLeft ?? 0,
          // Its start is on screen inside the box (a label longer than
          // the box can't show whole).
          visible:
            edges !== undefined &&
            box.left >= edges.left - 0.5 &&
            box.left < edges.right &&
            (box.width > edges.width || box.right <= edges.right + 0.5),
        };
      });
      expect(shown.scrolled).toBeGreaterThan(0);
      expect(shown.visible).toBe(true);
      expect(await pageScrollsSideways(page)).toBe(false);
      await expectNoAxeViolations(page);
      await expectLayoutSafe(page);
      expect(errors).toEqual([]);
    });

    test("Enter and Space open and close an accordion section", async ({
      page,
    }) => {
      const { errors } = await openGallery(page);
      const accordion = dataDemo(page, "accordion", "accordion");
      const refund = accordion.getByRole("button", {
        name: "Can I get a refund?",
      });
      const license = accordion.getByRole("button", {
        name: "Where is my license key?",
      });
      const refundText = accordion.getByText("Within 14 days");
      await expect(accordion.getByRole("heading", { level: 4 })).toHaveCount(3);

      await tabTo(page, refund);
      await expect(refund).toHaveAttribute("aria-expanded", "false");
      await expect(refundText).toBeHidden();
      await page.keyboard.press("Enter");
      await expect(refund).toHaveAttribute("aria-expanded", "true");
      await expect(refundText).toBeVisible();
      // The section is a group named by its button.
      await expect(
        accordion.getByRole("group", { name: "Can I get a refund?" }),
      ).toBeVisible();
      await page.keyboard.press("Space");
      await expect(refund).toHaveAttribute("aria-expanded", "false");
      await expect(refundText).toBeHidden();
      await page.keyboard.press("Space");
      await expect(refund).toHaveAttribute("aria-expanded", "true");

      // One open at a time: opening the next closes this one. Tab skips the
      // open section's text, which holds no control, and reaches the next
      // heading.
      await page.keyboard.press("Tab");
      await expect(license).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(license).toHaveAttribute("aria-expanded", "true");
      await expect(refund).toHaveAttribute("aria-expanded", "false");

      // Several open at once where allowed; a disabled section stays shut.
      const several = dataDemo(page, "accordion", "long-accordion");
      const first = several.getByRole("button", {
        name: STRESS_NAMES.unbroken,
      });
      const second = several.getByRole("button", { name: STRESS_NAMES.spaced });
      await expect(first).toHaveAttribute("aria-expanded", "true");
      await tabTo(page, second);
      await page.keyboard.press("Enter");
      await expect(second).toHaveAttribute("aria-expanded", "true");
      await expect(first).toHaveAttribute("aria-expanded", "true");
      await expect(
        several.getByRole("button", { name: /^Seller history/ }),
      ).toBeDisabled();

      await expectNoAxeViolations(page);
      await expectLayoutSafe(page);
      expect(errors).toEqual([]);
    });

    for (const [section, name, label] of [
      ["table", "wide-table", "Review queue, light theme"],
      ["codeblock", "long-code-block", "License check command, light theme"],
    ] as const) {
      test(`${name}: scrolls sideways inside a focusable, named scroller while the page doesn't`, async ({
        page,
      }) => {
        await openGallery(page);
        const scroller = dataDemo(page, section, name).getByRole("region", {
          name: label,
        });
        await expect(scroller).toHaveAttribute("data-layout", "scroller");
        await expect(scroller).toHaveAttribute("tabindex", "0");
        const size = await scroller.evaluate((element) => ({
          scroll: element.scrollWidth,
          client: element.clientWidth,
          left: element.scrollLeft,
        }));
        // Wider than its box at every width, and starting at the start.
        expect(size.scroll).toBeGreaterThan(size.client);
        expect(size.left).toBe(0);
        expect(await pageScrollsSideways(page)).toBe(false);

        // Tab reaches it with a visible focus ring, and the arrow keys
        // scroll it; the page stays put.
        await tabTo(page, scroller);
        expect(
          await scroller.evaluate((element) => {
            const style = getComputedStyle(element);
            return (
              element.matches(":focus-visible") &&
              style.outlineStyle === "solid" &&
              Number.parseFloat(style.outlineWidth) >= 2
            );
          }),
        ).toBe(true);
        for (let press = 0; press < 5; press++) {
          await page.keyboard.press("ArrowRight");
        }
        await expect
          .poll(() => scroller.evaluate((element) => element.scrollLeft))
          .toBeGreaterThan(0);
        expect(await pageScrollsSideways(page)).toBe(false);
        await expectLayoutSafe(page);
      });
    }

    test("a long CodeBlock keeps its 300-character line whole, as plain text", async ({
      page,
    }) => {
      await openGallery(page);
      const code = dataDemo(page, "codeblock", "long-code-block").locator(
        "pre > code",
      );
      const text = (await code.textContent()) ?? "";
      expect(text).not.toContain("\n");
      expect(text.length).toBeGreaterThanOrEqual(300);
      // One line on screen: no wrapping.
      const lineHeight = await code.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).lineHeight),
      );
      const box = await code.evaluate(
        (element) => element.getBoundingClientRect().height,
      );
      expect(box).toBeLessThan(lineHeight * 1.5);
    });

    test("the copy button copies the code and says so; when the browser refuses, it selects the code", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const { errors } = await openGallery(page);
      const demo = dataDemo(page, "codeblock", "code-block");
      const copy = demo.getByRole("button", { name: "Copy" });
      const status = demo.getByRole("status");
      await expect(status).toHaveText("");

      await pressWithKeyboard(copy);
      await expect(status).toHaveText("Copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        "npx @ai-market/cli install postgres-mcp",
      );
      await expect(copy).toBeFocused();

      await page.evaluate(() => {
        navigator.clipboard.writeText = () =>
          Promise.reject(new DOMException("Denied", "NotAllowedError"));
      });
      await pressWithKeyboard(copy);
      await expect(status).toHaveText(/^Couldn't copy/);
      expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
        "npx @ai-market/cli install postgres-mcp",
      );
      expect(errors).toEqual([]);
    });

    test("the Table: Tab enters at a row, the arrow keys move, Space selects, Enter on a header sorts", async ({
      page,
    }) => {
      const { errors } = await openGallery(page);
      const demo = dataDemo(page, "table", "sortable-table");
      const table = demo.getByRole("grid", {
        name: "Your listings, light theme",
      });
      const rows = table.locator("tbody").getByRole("row");
      const firstNames = () =>
        rows.evaluateAll((elements) =>
          elements.map(
            (row) =>
              row.querySelector('[role="rowheader"]')?.textContent?.trim() ??
              "",
          ),
        );
      const header = (name: string) =>
        table.getByRole("columnheader", { name, exact: true });
      await expect(header("Name")).toHaveAttribute("aria-sort", "ascending");

      // The region, then the grid, which focuses its first row.
      await tabTo(page, demo.getByRole("region"));
      await page.keyboard.press("Tab");
      await expect(rows.first()).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(rows.nth(1)).toBeFocused();
      await page.keyboard.press("Space");
      await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
      await expect(demo.locator("output")).toHaveAttribute(
        "data-selected-count",
        "1",
      );
      await expect(
        rows.nth(1).getByRole("checkbox", {
          name: `Select ${(await firstNames())[1]}`,
        }),
      ).toBeChecked();
      await page.keyboard.press("Space");
      await expect(rows.nth(1)).toHaveAttribute("aria-selected", "false");

      // Up into the header row: the select-all checkbox, then the headers.
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      const selectAll = table.getByRole("checkbox", { name: "Select all" });
      await expect(selectAll).toBeFocused();
      for (const name of ["Name", "Status", "Version", "Sales"]) {
        await page.keyboard.press("ArrowRight");
        await expect(header(name)).toBeFocused();
      }
      await page.keyboard.press("Enter");
      await expect(header("Sales")).toHaveAttribute("aria-sort", "ascending");
      await expect(header("Name")).not.toHaveAttribute(
        "aria-sort",
        "ascending",
      );
      expect((await firstNames())[0]).toBe(STRESS_NAMES.spaced);
      await page.keyboard.press("Enter");
      await expect(header("Sales")).toHaveAttribute("aria-sort", "descending");
      expect((await firstNames())[0]).toBe("Postgres MCP server");

      // Select all from the header, with Space on its checkbox.
      await page.keyboard.press("Home");
      await expect(selectAll).toBeFocused();
      await page.keyboard.press("Space");
      await expect(demo.locator("output")).toHaveAttribute(
        "data-selected-count",
        "4",
      );
      for (const row of await rows.all()) {
        await expect(row).toHaveAttribute("aria-selected", "true");
      }

      // Tab leaves the grid in one press.
      await page.keyboard.press("Tab");
      await expect(
        dataDemo(page, "table", "wide-table").getByRole("region"),
      ).toBeFocused();
      await expectNoAxeViolations(page);
      await expectLayoutSafe(page);
      expect(errors).toEqual([]);
    });

    test("the Stepper names the current step to screen readers and marks completed steps in words", async ({
      page,
    }) => {
      await openGallery(page);
      const list = dataDemo(page, "stepper", "stepper").getByRole("list", {
        name: "Listing steps, light theme",
      });
      const steps = list.getByRole("listitem");
      await expect(steps).toHaveCount(6);
      const current = list.locator('[aria-current="step"]');
      await expect(current).toHaveCount(1);
      await expect(current).toContainText("Delivery");

      // What screen readers get: each step's name without the hidden marker,
      // completed steps marked in words, not only with a check mark.
      expect(await list.ariaSnapshot()).toBe(
        [
          '- list "Listing steps, light theme":',
          "  - listitem: Type and department Completed",
          "  - listitem: Details Completed",
          "  - listitem: Delivery",
          "  - listitem: Manifest",
          "  - listitem: Pricing and license",
          "  - listitem: Review and submit",
        ].join("\n"),
      );

      // The third item, a list item (where `aria-current` is allowed), is
      // the current one: screen readers announce it as "current step".
      await expect(steps.nth(2)).toHaveAttribute("aria-current", "step");
    });
  },
);
