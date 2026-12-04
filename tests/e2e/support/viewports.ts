import { devices, type PlaywrightTestProject } from "@playwright/test";

// The six test widths of the responsive harness (P0-18, D-026), shared by
// playwright.config.ts and the tests. docs/UI.md lists the widths; the
// heights are common devices at each width, so full-screen layouts and
// bottom bars are checked at real proportions.

/**
 * Tests with this tag run once in each of the six responsive projects and
 * not in the default `chromium` project. Page layout tests carry it; tests of
 * headers, files and APIs don't, so they still run once.
 */
export const RESPONSIVE_TAG = "@responsive";

/** Matches the tag in a test's title line, for `grep` and `grepInvert`. */
export const RESPONSIVE_TAG_PATTERN = new RegExp(`${RESPONSIVE_TAG}\\b`);

export interface ResponsiveViewport {
  readonly width: number;
  readonly height: number;
  /**
   * Phones and tablets: the browser honors the page's viewport meta tag
   * (`isMobile`), reports a touch screen without hover, and the check fails
   * if the page lays out wider than the screen.
   */
  readonly touch: boolean;
}

export const RESPONSIVE_VIEWPORTS: readonly ResponsiveViewport[] = [
  // Small phone (iPhone SE, first generation).
  { width: 320, height: 568, touch: true },
  // Phone (iPhone SE, later generations).
  { width: 375, height: 667, touch: true },
  // Tablet in portrait.
  { width: 768, height: 1024, touch: true },
  // Small laptop, or a tablet in landscape.
  { width: 1024, height: 768, touch: false },
  // Laptop.
  { width: 1280, height: 800, touch: false },
  // Desktop.
  { width: 1920, height: 1080, touch: false },
];

/** Widths of the screenshot matrix attached to each pull request run (docs/UI.md review checklist). */
export const SCREENSHOT_WIDTHS: readonly number[] = [375, 768, 1280];

export function responsiveProjectName(width: number): string {
  return `responsive-${width}`;
}

/**
 * Playwright starts headless Chromium with this flag, which hides scroll
 * bars. Desktop browsers with classic scroll bars (Windows by default) give
 * the page's vertical scroll bar about 15 px of the width, so the desktop
 * widths show it: a `100vw` element then overflows, as it does for those
 * users. Phones and tablets draw scroll bars over the page, so the flag
 * changes nothing there.
 */
export const HIDE_SCROLLBARS_FLAG = "--hide-scrollbars";

/**
 * One Playwright project per test width. Each runs only the tests tagged
 * {@link RESPONSIVE_TAG}, in Chromium, with reduced motion so transitions
 * never catch a layout or a screenshot halfway.
 */
export function responsiveProjects(
  chromiumExecutablePath?: string,
): PlaywrightTestProject[] {
  return RESPONSIVE_VIEWPORTS.map(({ width, height, touch }) => {
    const launchOptions = {
      ...(chromiumExecutablePath
        ? { executablePath: chromiumExecutablePath }
        : {}),
      ...(touch ? {} : { ignoreDefaultArgs: [HIDE_SCROLLBARS_FLAG] }),
    };
    return {
      name: responsiveProjectName(width),
      grep: RESPONSIVE_TAG_PATTERN,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width, height },
        screen: { width, height },
        // One device pixel per CSS pixel keeps screenshots small; the
        // layout is the same at any pixel density.
        deviceScaleFactor: 1,
        isMobile: touch,
        hasTouch: touch,
        reducedMotion: "reduce",
        ...(Object.keys(launchOptions).length > 0 ? { launchOptions } : {}),
      },
    };
  });
}
