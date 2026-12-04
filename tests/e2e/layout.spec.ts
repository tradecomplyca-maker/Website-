import { expect, test } from "@playwright/test";

import { THEMES } from "../../src/lib/design-tokens";
import { expectLayoutSafe } from "./support/layout";
import { applyPseudoLocale } from "./support/pseudo-locale";
import { captureScreenshot } from "./support/screenshots";
import { RESPONSIVE_TAG } from "./support/viewports";

// Every page at the six test widths (P0-18, D-026): no sideways scrolling,
// nothing escaping its box, and no header, sticky bar, dialog or toast
// covering what it must not, in both themes and with text 35% longer. The
// light and dark runs at 375, 768 and 1280 px also make the screenshot
// matrix that CI attaches to each pull request run.

// A pull request that adds a page adds it here (.claude/rules/ui.md), as it
// does to tests/e2e/security-headers.spec.ts.
const PAGES = ["/"];

for (const path of PAGES) {
  test.describe(`${path} layout`, { tag: RESPONSIVE_TAG }, () => {
    for (const theme of THEMES) {
      test(`fits the screen in the ${theme} theme`, async ({
        page,
      }, testInfo) => {
        await page.emulateMedia({ colorScheme: theme });
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);

        // The screenshot is taken even when the check fails, to show why.
        try {
          await expectLayoutSafe(page);
        } finally {
          await captureScreenshot(page, testInfo, path, theme);
        }
      });
    }

    test("fits the screen with every text 35% longer (pseudo-locale)", async ({
      page,
    }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);

      expect(await applyPseudoLocale(page)).toBeGreaterThan(0);
      await expectLayoutSafe(page);
    });
  });
}
