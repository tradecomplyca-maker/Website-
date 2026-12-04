import { describe, expect, it } from "vitest";

import playwrightConfig from "../../playwright.config";
import devUiConfig from "../../playwright.dev-ui.config";
import {
  HIDE_SCROLLBARS_FLAG,
  RESPONSIVE_TAG,
  RESPONSIVE_TAG_PATTERN,
  responsiveProjects,
  SCREENSHOT_WIDTHS,
} from "../e2e/support/viewports";

// The responsive harness (P0-18, D-026): which tests run at which widths is
// decided by the project list, so a change to it shows up here first.

const projects = playwrightConfig.projects ?? [];
const responsive = projects.filter((project) =>
  project.name?.startsWith("responsive-"),
);

type Patterns = RegExp | RegExp[] | undefined;

function matchesAny(patterns: Patterns, titleLine: string): boolean {
  if (patterns === undefined) return false;
  return (Array.isArray(patterns) ? patterns : [patterns]).some((pattern) =>
    pattern.test(titleLine),
  );
}

/** Whether a project runs a test with this title line, as Playwright decides. */
function runs(project: (typeof projects)[number], titleLine: string): boolean {
  const included =
    project.grep === undefined || matchesAny(project.grep, titleLine);
  return included && !matchesAny(project.grepInvert, titleLine);
}

describe("playwright.config responsive projects", () => {
  it("tests at exactly 320, 375, 768, 1024, 1280 and 1920 px", () => {
    expect(responsive.map((project) => project.name)).toEqual([
      "responsive-320",
      "responsive-375",
      "responsive-768",
      "responsive-1024",
      "responsive-1280",
      "responsive-1920",
    ]);
    expect(responsive.map((project) => project.use?.viewport)).toEqual([
      { width: 320, height: 568 },
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 1920, height: 1080 },
    ]);
  });

  it("treats phones and tablets as touch screens that honor the viewport meta tag", () => {
    for (const project of responsive) {
      const width = project.use?.viewport?.width ?? 0;
      expect(project.use?.isMobile).toBe(width < 1024);
      expect(project.use?.hasTouch).toBe(width < 1024);
      expect(project.use?.deviceScaleFactor).toBe(1);
      expect(project.use?.reducedMotion).toBe("reduce");
    }
  });

  it("shows classic scroll bars at desktop widths, as Windows does", () => {
    // Headless Chromium hides them by default, which would let a 100vw
    // element pass where real desktop users scroll sideways.
    const byWidth = (path?: string) =>
      responsiveProjects(path).map((project) => [
        project.use?.viewport?.width,
        project.use?.launchOptions,
      ]);

    expect(byWidth()).toEqual([
      [320, undefined],
      [375, undefined],
      [768, undefined],
      [1024, { ignoreDefaultArgs: [HIDE_SCROLLBARS_FLAG] }],
      [1280, { ignoreDefaultArgs: [HIDE_SCROLLBARS_FLAG] }],
      [1920, { ignoreDefaultArgs: [HIDE_SCROLLBARS_FLAG] }],
    ]);
    expect(HIDE_SCROLLBARS_FLAG).toBe("--hide-scrollbars");
    expect(byWidth("/opt/chromium").slice(2, 4)).toEqual([
      [768, { executablePath: "/opt/chromium" }],
      [
        1024,
        {
          executablePath: "/opt/chromium",
          ignoreDefaultArgs: [HIDE_SCROLLBARS_FLAG],
        },
      ],
    ]);
  });

  it("runs layout tests at every width and other tests once", () => {
    const chromium = projects.find((project) => project.name === "chromium");
    expect(chromium).toBeDefined();
    if (!chromium) return;

    const layoutTest = `layout.spec.ts / layout fits the screen ${RESPONSIVE_TAG}`;
    const headerTest = "security-headers.spec.ts sends the headers on /";

    expect(runs(chromium, layoutTest)).toBe(false);
    expect(runs(chromium, headerTest)).toBe(true);
    for (const project of responsive) {
      expect(runs(project, layoutTest)).toBe(true);
      expect(runs(project, headerTest)).toBe(false);
    }
  });

  it("matches the tag as a whole word only", () => {
    expect(RESPONSIVE_TAG_PATTERN.test("fits the screen @responsive")).toBe(
      true,
    );
    expect(RESPONSIVE_TAG_PATTERN.test("fits the screen @responsiveness")).toBe(
      false,
    );
    expect(RESPONSIVE_TAG_PATTERN.test("the page is responsive")).toBe(false);
  });

  it("takes screenshots only at widths that are tested", () => {
    const widths = responsive.map((project) => project.use?.viewport?.width);
    expect(SCREENSHOT_WIDTHS).toEqual([375, 768, 1280]);
    for (const width of SCREENSHOT_WIDTHS) expect(widths).toContain(width);
  });
});

describe("playwright.dev-ui.config", () => {
  // /dev/ui exists only under `next dev` (D-024), so its component tests
  // (P0-12a, D-027) get their own config and server.
  it("runs the /dev/ui tests under next dev on a port of its own", () => {
    const server = devUiConfig.webServer;
    expect(Array.isArray(server)).toBe(false);
    if (server === undefined || Array.isArray(server)) return;
    expect(server.command).toBe("npm run dev -- --port 3300");
    expect(server.url).toBe("http://localhost:3300/dev/ui");
    expect(server.reuseExistingServer).toBe(false);
    expect(devUiConfig.use?.baseURL).toBe("http://localhost:3300");
    expect(devUiConfig.testDir).toBe("./tests/dev-ui");
  });

  it("uses the same six responsive projects as the main suite", () => {
    const chromium =
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim() || undefined;
    expect(devUiConfig.projects).toEqual(responsiveProjects(chromium));
  });

  it("keeps its results apart from the main suite's", () => {
    expect(devUiConfig.outputDir).toBe("./test-results/dev-ui");
    expect(JSON.stringify(devUiConfig.reporter)).toContain(
      "playwright-report/dev-ui",
    );
  });
});
