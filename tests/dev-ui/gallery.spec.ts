import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { THEMES } from "../../src/lib/design-tokens";
import { expectLayoutSafe } from "../e2e/support/layout";
import { applyPseudoLocale } from "../e2e/support/pseudo-locale";
import { RESPONSIVE_TAG } from "../e2e/support/viewports";

// The UI primitives in the /dev/ui gallery (P0-12a, P0-12b, D-027,
// D-028), at each of the six test widths: axe finds no WCAG 2.1 or 2.2 A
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
 * opens with its button), and every radio in a group but one: the checked
 * one, or the first that is enabled, as browsers do (a group is the radios
 * with one name in one form).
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
        return {
          outside: false,
          index: Number(element.getAttribute(attribute) ?? -1),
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
