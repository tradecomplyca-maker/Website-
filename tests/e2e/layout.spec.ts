import { expect, test } from "@playwright/test";

import { THEMES } from "../../src/lib/design-tokens";
import { PSEUDO_LOCALE } from "../../src/lib/pseudo-locale";
import { expectLayoutSafe } from "./support/layout";
import { pseudoLocalePath, untranslatedText } from "./support/pseudo-locale";
import { captureScreenshot } from "./support/screenshots";
import { RESPONSIVE_TAG } from "./support/viewports";

// Every page at the six test widths (P0-18, D-026): no sideways scrolling,
// nothing escaping its box, and no header, sticky bar, dialog or toast
// covering what it must not, in both themes and in the pseudo-locale, where
// every string comes from the messages, 35% longer (D-031). The light and
// dark runs at 375, 768 and 1280 px also make the screenshot matrix that CI
// attaches to each pull request run.

// A pull request that adds a page adds it here (.claude/rules/ui.md), as it
// does to tests/e2e/security-headers.spec.ts.
const PAGES = ["/", "/security/disclosure"];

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

    // The page in the en-XA pseudo-locale, which test and preview builds
    // serve (D-031): every message from en.json, about 35% longer.
    test("fits the screen with every text 35% longer (pseudo-locale)", async ({
      page,
    }) => {
      const response = await page.goto(pseudoLocalePath(path));
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", PSEUDO_LOCALE);

      expect(await untranslatedText(page)).toEqual([]);
      await expectLayoutSafe(page);
    });
  });
}
