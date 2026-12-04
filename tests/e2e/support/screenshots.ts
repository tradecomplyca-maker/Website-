import path from "node:path";

import type { Page, TestInfo } from "@playwright/test";

import { SCREENSHOT_WIDTHS } from "./viewports";

/**
 * Folder of the screenshot matrix, under Playwright's output folder
 * (`test-results/`, emptied at the start of every run). CI uploads it as an
 * artifact and links it in the job summary (.github/workflows/ci.yml).
 */
export const SCREENSHOT_FOLDER = "screenshots";

/** "/" is "home"; "/l/some-slug" is "l-some-slug". */
export function screenshotName(pagePath: string): string {
  const name = pagePath
    .replace(/[?#].*$/, "")
    .split("/")
    .filter(Boolean)
    .join("-")
    .replace(/[^A-Za-z0-9-]/g, "_");
  return name || "home";
}

/**
 * Saves a full-page screenshot for the matrix (375, 768 and 1280 px, light
 * and dark) and attaches it to the test's report. At other widths it does
 * nothing. File names sort by page, then width, then theme, such as
 * `home-375-dark.png`.
 */
export async function captureScreenshot(
  page: Page,
  testInfo: TestInfo,
  pagePath: string,
  theme: string,
): Promise<void> {
  const width = page.viewportSize()?.width;
  if (width === undefined || !SCREENSHOT_WIDTHS.includes(width)) return;

  const file = `${screenshotName(pagePath)}-${width}-${theme}.png`;
  const body = await page.screenshot({
    path: path.join(testInfo.project.outputDir, SCREENSHOT_FOLDER, file),
    fullPage: true,
    animations: "disabled",
  });
  await testInfo.attach(file, { body, contentType: "image/png" });
}
