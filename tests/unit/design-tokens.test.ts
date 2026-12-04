import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  CONTRAST_REQUIREMENTS,
  DECORATIVE_COLOR_TOKENS,
  RISK_LEVELS,
  STATUS_TONES,
  checkContrast,
  contrastRatio,
  readColorTokens,
  readThemeVariables,
  relativeLuminance,
  toPixels,
  variablesWithPrefix,
  type ColorToken,
} from "@/lib/design-tokens";

// The design tokens (P0-11, D-024), read from the stylesheet itself, so
// these checks can never drift from the values the site ships.

const ROOT = path.resolve(import.meta.dirname, "../..");

function read(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

/** Files under src/ with one of the extensions, relative to the repo root. */
function sourceFiles(...extensions: string[]): string[] {
  return readdirSync(path.join(ROOT, "src"), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => extensions.some((extension) => file.endsWith(extension)))
    .map((file) => path.join("src", file));
}

function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

const STYLESHEET = read("src/styles/globals.css");
const variables = readThemeVariables(STYLESHEET);
const colors = readColorTokens(STYLESHEET);

function valuesWithPrefix(prefix: string): Record<string, string> {
  return Object.fromEntries(
    variablesWithPrefix(variables, prefix).map(([name, value]) => [
      name.slice(prefix.length),
      value,
    ]),
  );
}

function colorToken(name: string): ColorToken {
  const token = colors.find((color) => color.name === name);
  if (token === undefined) throw new Error(`${name} is missing`);
  return token;
}

/** HSL hue in degrees, from -180 to 180, so reds near 0 stay together. */
function hue(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255,
  );
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  if (delta === 0) return 0;
  const degrees =
    max === red
      ? 60 * (((green - blue) / delta) % 6)
      : max === green
        ? 60 * ((blue - red) / delta + 2)
        : 60 * ((red - green) / delta + 4);
  return degrees > 180 ? degrees - 360 : degrees;
}

describe("design token helpers", () => {
  it("computes WCAG contrast ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#2361c6", "#2361c6")).toBe(1);
    // The classic borderline gray: just under 4.5:1 on white.
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("rejects a color that isn't six-digit hex", () => {
    expect(() => relativeLuminance("#fff")).toThrow(/six-digit/);
    expect(() => relativeLuminance("rgb(0 0 0)")).toThrow(/six-digit/);
  });

  it("converts rem and px lengths at a 16 px root", () => {
    expect(toPixels("0.75rem")).toBe(12);
    expect(toPixels("1px")).toBe(1);
    expect(() => toPixels("1em")).toThrow(/rem or px/);
  });

  const palette = "@theme static { --palette-white: #ffffff; }";
  const colorRule = (value: string) =>
    `${palette} @layer theme { :root, [data-theme] { --color-x: ${value}; } }`;

  it("reads a token's light and dark value through the palette", () => {
    expect(
      readColorTokens(
        colorRule("light-dark(var(--palette-white), var(--palette-white))"),
      ),
    ).toEqual([{ name: "--color-x", light: "#ffffff", dark: "#ffffff" }]);
  });

  it("rejects a color token without both themes", () => {
    expect(() => readColorTokens(colorRule("var(--palette-white)"))).toThrow(
      /light-dark/,
    );
    expect(() =>
      readColorTokens(colorRule("light-dark(var(--palette-white))")),
    ).toThrow(/light-dark/);
  });

  it("rejects a color token that bypasses the palette", () => {
    expect(() =>
      readColorTokens(colorRule("light-dark(var(--palette-white), #000000)")),
    ).toThrow(/not a palette variable/);
    expect(() =>
      readColorTokens(
        colorRule("light-dark(var(--palette-white), var(--palette-black))"),
      ),
    ).toThrow(/not a palette variable/);
  });

  it("ignores declarations in comments", () => {
    expect(readThemeVariables("@theme { /* --old: 1; */ --new: 2; }")).toEqual(
      new Map([["--new", "2"]]),
    );
  });

  it("refuses to check contrast for a token that doesn't exist", () => {
    expect(() =>
      checkContrast(colors, [
        {
          foreground: "--color-missing",
          background: "--color-canvas",
          minimum: 3,
        },
      ]),
    ).toThrow(/--color-missing/);
  });
});

describe("color tokens", () => {
  it("cover every semantic color and every risk level", () => {
    const expected = [
      "canvas",
      "surface",
      "fg",
      "fg-muted",
      "border",
      "border-strong",
      "focus",
      "link",
      "accent",
      "accent-fg",
      "backdrop",
      ...[
        ...STATUS_TONES,
        ...RISK_LEVELS.map((level) => `risk-${level}`),
      ].flatMap((name) => [`${name}-fg`, `${name}-bg`]),
    ].map((name) => `--color-${name}`);

    expect(colors.map((color) => color.name).sort()).toEqual(expected.sort());
  });

  it("each have a Tailwind utility name that reads the token itself", () => {
    expect(valuesWithPrefix("--color-")).toEqual(
      Object.fromEntries(
        colors.map(({ name }) => [
          name.slice("--color-".length),
          `var(${name})`,
        ]),
      ),
    );
  });

  it.each(
    checkContrast(colors).map((result) => [
      result.theme,
      result.foreground,
      result.background,
      result.minimum,
      result,
    ]),
  )(
    "%s theme: %s on %s reaches %s:1",
    (_theme, _foreground, _background, minimum, result) => {
      expect(result.ratio).toBeGreaterThanOrEqual(minimum);
    },
  );

  it("are each checked for contrast, unless purely decorative", () => {
    const checked = new Set(
      CONTRAST_REQUIREMENTS.flatMap(({ foreground, background }) => [
        foreground,
        background,
      ]),
    );
    const unchecked = colors
      .map(({ name }) => name)
      .filter((name) => !checked.has(name));

    expect(unchecked).toEqual(DECORATIVE_COLOR_TOKENS);
  });

  it("use near-black dark backgrounds, never pure black", () => {
    for (const name of ["--color-canvas", "--color-surface"]) {
      const { dark } = colorToken(name);
      expect(dark, name).not.toBe("#000000");
      expect(relativeLuminance(dark), name).toBeGreaterThan(0);
      expect(relativeLuminance(dark), name).toBeLessThan(0.02);
    }
  });

  it("keep the fixed risk hues: low green, medium amber, high orange, blocked red", () => {
    const hues: Record<(typeof RISK_LEVELS)[number], [number, number]> = {
      low: [100, 170],
      medium: [38, 55],
      high: [15, 35],
      blocked: [-12, 12],
    };
    for (const level of RISK_LEVELS) {
      const [lowest, highest] = hues[level];
      for (const part of ["fg", "bg"]) {
        const token = colorToken(`--color-risk-${level}-${part}`);
        for (const value of [token.light, token.dark]) {
          expect(hue(value), `${token.name} ${value}`).toBeGreaterThanOrEqual(
            lowest,
          );
          expect(hue(value), `${token.name} ${value}`).toBeLessThanOrEqual(
            highest,
          );
        }
      }
    }
  });
});

describe("themes", () => {
  const css = withoutComments(STYLESHEET).replace(/\s+/g, " ");

  it("follow the operating system unless data-theme overrides it", () => {
    expect(css).toContain(":root { color-scheme: light dark; }");
    expect(css).toContain('[data-theme="light"] { color-scheme: light; }');
    expect(css).toContain('[data-theme="dark"] { color-scheme: dark; }');
  });

  it("declare the color values on every element that sets a theme", () => {
    expect(css).toMatch(/:root, \[data-theme\] \{ --color-canvas:/);
    expect(css).toContain(
      "body, [data-theme] { background-color: var(--color-canvas); color: var(--color-fg); }",
    );
  });

  it("drive the dark: variant from data-theme and the system preference", () => {
    const variant = /@custom-variant dark \{(.*?)@slot;.*?@slot;/.exec(css);
    expect(variant).not.toBeNull();
    expect(variant?.[0]).toContain('[data-theme="dark"]');
    expect(variant?.[0]).toContain("@media (prefers-color-scheme: dark)");
  });

  it("flip only through data-theme", () => {
    // `scheme-*` utilities and a `color-scheme` of a component's own turn
    // native controls dark while the tokens stay light, and `not-dark:`
    // compiles to nothing (src/styles/globals.css).
    for (const file of sourceFiles(".ts", ".tsx")) {
      expect(
        read(file).match(
          /(?<![\w-])(?:not-dark:|scheme-(?:normal|light|dark|light-dark|only-light|only-dark)\b)/g,
        ),
        file,
      ).toBeNull();
    }
    for (const file of sourceFiles(".css")) {
      const declarations =
        withoutComments(read(file)).match(/(?<![\w-])color-scheme\s*:/g) ?? [];
      expect(declarations.length, file).toBe(
        file === path.join("src", "styles", "globals.css") ? 3 : 0,
      );
    }
  });
});

describe("base styles", () => {
  const css = withoutComments(STYLESHEET).replace(/\s+/g, " ");

  it("underline links, so they don't rely on color alone", () => {
    expect(css).toMatch(
      /@layer base \{.* a \{ color: var\(--color-link\); text-decoration-line: underline;/,
    );
  });

  it("give placeholders the muted text color, which reaches 4.5:1", () => {
    expect(css).toMatch(
      /@layer base \{.* ::placeholder \{ color: var\(--color-fg-muted\); \}/,
    );
    expect(CONTRAST_REQUIREMENTS).toContainEqual({
      foreground: "--color-fg-muted",
      background: "--color-surface",
      minimum: 4.5,
    });
  });
});

describe("sizes, layers and motion", () => {
  it("use exactly the z-index scale from docs/UI.md", () => {
    expect(valuesWithPrefix("--z-index-")).toEqual({
      base: "0",
      dropdown: "10",
      sticky: "20",
      header: "30",
      overlay: "40",
      dialog: "50",
      toast: "60",
    });
  });

  it("use the type scale 12, 14, 16, 20, 24 and 32 px with line heights on the 4 px grid", () => {
    const sizes = variablesWithPrefix(variables, "--text-");

    expect(sizes.map(([, size]) => toPixels(size))).toEqual([
      12, 14, 16, 20, 24, 32,
    ]);
    for (const [name, size] of sizes) {
      const lineHeight = toPixels(variables.get(`${name}--line-height`) ?? "");
      expect(lineHeight % 4, name).toBe(0);
      expect(lineHeight, name).toBeGreaterThan(toPixels(size));
    }
  });

  it("allow three font weights", () => {
    expect(valuesWithPrefix("--font-weight-")).toEqual({
      normal: "400",
      medium: "500",
      semibold: "600",
    });
  });

  it("use a 4 px grid, one 8 px radius and 1 px borders", () => {
    expect(toPixels(variables.get("--spacing") ?? "")).toBe(4);
    expect(variablesWithPrefix(variables, "--radius")).toEqual([
      ["--radius", "0.5rem"],
    ]);
    expect(variables.get("--border-width")).toBe("1px");
  });

  it("use Tailwind's default breakpoints and a 1200 px content width", () => {
    const tailwindDefaults = readThemeVariables(
      read("node_modules/tailwindcss/theme.css"),
    );

    expect(variablesWithPrefix(variables, "--breakpoint-")).toEqual(
      variablesWithPrefix(tailwindDefaults, "--breakpoint-"),
    );
    expect(toPixels(variables.get("--container-content") ?? "")).toBe(1200);
  });

  it("animate for 150 to 250 ms, easing out, and not at all for reduced motion", () => {
    const durations = Object.values(
      valuesWithPrefix("--transition-duration-"),
    ).map((duration) => Number(/^(\d+)ms$/.exec(duration)?.[1]));

    expect(durations.length).toBeGreaterThan(0);
    for (const duration of durations) {
      expect(duration).toBeGreaterThanOrEqual(150);
      expect(duration).toBeLessThanOrEqual(250);
    }
    expect(variables.get("--default-transition-duration")).toMatch(
      /^var\(--transition-duration-\w+\)$/,
    );
    expect(variables.get("--ease-out")).toBe("cubic-bezier(0, 0, 0.2, 1)");
    expect(variables.get("--default-transition-timing-function")).toBe(
      "var(--ease-out)",
    );
    expect(withoutComments(STYLESHEET).replace(/\s+/g, " ")).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{ \*, ::before, ::after \{ animation-duration: 0\.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0\.01ms !important;/,
    );
  });
});

describe("fonts", () => {
  const fonts = read("src/styles/fonts.ts");

  it("are two self-hosted families from npm packages, Latin only, swapped in", () => {
    const sources = [...fonts.matchAll(/src: "([^"]+)"/g)].map(
      ([, source]) => source ?? "",
    );

    expect(fonts).not.toContain("next/font/google");
    expect(fonts.match(/localFont\(/g)).toHaveLength(2);
    expect(fonts.match(/display: "swap"/g)).toHaveLength(2);
    expect(sources).toHaveLength(2);
    for (const source of sources) {
      expect(source).toMatch(
        /^\.\.\/\.\.\/node_modules\/@fontsource-variable\/[\w-]+\/files\/[\w-]+-latin-wght-normal\.woff2$/,
      );
      expect(existsSync(path.join(ROOT, "src/styles", source)), source).toBe(
        true,
      );
    }
  });

  it("are what the font tokens read", () => {
    const defined = [...fonts.matchAll(/variable: "(--[\w-]+)"/g)].map(
      ([, name]) => name,
    );
    const used = variablesWithPrefix(variables, "--font-")
      .filter(([name]) => !name.startsWith("--font-weight-"))
      .map(([, value]) => /^var\((--[\w-]+)\)/.exec(value)?.[1]);

    expect(used).toEqual(defined);
  });
});

describe("stylesheet rules", () => {
  const stylesheets = sourceFiles(".css");

  it("keep hex colors to the palette", () => {
    const palette = variablesWithPrefix(variables, "--palette-");
    for (const [name, value] of palette) {
      expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
    }

    for (const file of stylesheets) {
      const outsidePalette = withoutComments(read(file)).replace(
        /--palette-[\w-]+\s*:\s*#[0-9a-f]{6}\s*;/g,
        "",
      );
      expect(outsidePalette.match(/#[0-9a-f]{3,8}\b/gi), file).toBeNull();
    }
  });

  it("keep hex colors out of components", () => {
    for (const file of sourceFiles(".ts", ".tsx")) {
      expect(
        read(file).match(
          /(?<![\w&])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi,
        ),
        file,
      ).toBeNull();
    }
  });

  it("use logical properties, never physical left and right", () => {
    const physical = [
      /(?<![\w-])(?:margin|padding|border|scroll-margin|scroll-padding)-(?:left|right)\b/g,
      /(?<![\w-])border-(?:top|bottom)-(?:left|right)-radius\b/g,
      /(?<![\w-])(?:left|right)\s*:/g,
      /(?<![\w-])(?:text-align|float|clear)\s*:\s*(?:left|right)\b/g,
    ];

    expect(stylesheets).toContain(path.join("src", "styles", "globals.css"));
    for (const file of stylesheets) {
      const css = withoutComments(read(file));
      for (const pattern of physical) {
        expect(css.match(pattern), file).toBeNull();
      }
    }
  });

  it("set z-index only from the scale", () => {
    for (const file of stylesheets) {
      for (const [, value] of withoutComments(read(file)).matchAll(
        /(?<![\w-])z-index\s*:\s*([^;}]+)/g,
      )) {
        expect(value?.trim(), file).toMatch(/^var\(--z-index-[a-z]+\)$/);
      }
    }
  });
});
