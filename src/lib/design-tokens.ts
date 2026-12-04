// Reads the design tokens out of src/styles/globals.css (P0-11, D-024), so
// the stylesheet stays the one source of every value: the unit tests check
// contrast and the token rules with this, and the dev-only /dev/ui gallery
// lists the tokens with it. Pure functions; callers read the file.

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** The fixed risk levels, mildest first (`--color-risk-<level>-fg` and `-bg`). */
export const RISK_LEVELS = ["low", "medium", "high", "blocked"] as const;

/** Status tones (`--color-<tone>-fg` and `-bg`), as docs/UI.md's Badge and Toast variants use them. */
export const STATUS_TONES = ["info", "success", "warning", "danger"] as const;

/** WCAG 2.1 AA minimum contrast for text (1.4.3). */
export const TEXT_CONTRAST = 4.5;
/**
 * WCAG 2.1 AA minimum contrast for focus rings, control edges and fills
 * (1.4.11). A color checked only at this level is never used for text.
 */
export const UI_CONTRAST = 3;

export interface ContrastRequirement {
  foreground: string;
  background: string;
  minimum: number;
}

const BACKGROUNDS = ["--color-canvas", "--color-surface"] as const;

function onEveryBackground(
  foreground: string,
  minimum: number,
): ContrastRequirement[] {
  return BACKGROUNDS.map((background) => ({ foreground, background, minimum }));
}

/** A tinted pair: its text on its own tint, on the canvas and on a surface. */
function tintedPair(name: string): ContrastRequirement[] {
  const foreground = `--color-${name}-fg`;
  return [
    { foreground, background: `--color-${name}-bg`, minimum: TEXT_CONTRAST },
    ...onEveryBackground(foreground, TEXT_CONTRAST),
  ];
}

/**
 * Body text, links and the focus ring on a status tint, as inside a Banner
 * (src/components/ui/banner.tsx).
 */
function onTint(tone: string): ContrastRequirement[] {
  const background = `--color-${tone}-bg`;
  return [
    { foreground: "--color-fg", background, minimum: TEXT_CONTRAST },
    { foreground: "--color-link", background, minimum: TEXT_CONTRAST },
    { foreground: "--color-focus", background, minimum: UI_CONTRAST },
  ];
}

/**
 * Every color pairing the interface uses, with the contrast it needs in both
 * themes. A new color token is added here; the unit tests fail for a token
 * that no requirement covers (only the decorative `--color-border` is
 * exempt).
 */
export const CONTRAST_REQUIREMENTS: readonly ContrastRequirement[] = [
  ...onEveryBackground("--color-fg", TEXT_CONTRAST),
  ...onEveryBackground("--color-fg-muted", TEXT_CONTRAST),
  ...onEveryBackground("--color-link", TEXT_CONTRAST),
  {
    foreground: "--color-accent-fg",
    background: "--color-accent",
    minimum: TEXT_CONTRAST,
  },
  ...onEveryBackground("--color-accent", UI_CONTRAST),
  ...onEveryBackground("--color-focus", UI_CONTRAST),
  ...onEveryBackground("--color-border-strong", UI_CONTRAST),
  ...STATUS_TONES.flatMap(tintedPair),
  ...STATUS_TONES.flatMap(onTint),
  ...RISK_LEVELS.map((level) => `risk-${level}`).flatMap(tintedPair),
];

/**
 * Color tokens with no contrast requirement: purely decorative. The
 * backdrop dims the page behind a dialog; no text sits on it.
 */
export const DECORATIVE_COLOR_TOKENS: readonly string[] = [
  "--color-border",
  "--color-backdrop",
];

function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** The text between the brace at `open` and its matching closing brace. */
function blockBody(css: string, open: number): string {
  let depth = 0;
  for (let index = open; index < css.length; index++) {
    if (css[index] === "{") depth++;
    if (css[index] === "}" && --depth === 0) {
      return css.slice(open + 1, index);
    }
  }
  throw new Error("The stylesheet has an unclosed block.");
}

/** Every custom property declared in the blocks that `opener` starts. */
function declarationsIn(css: string, opener: RegExp): Map<string, string> {
  const source = withoutComments(css);
  const variables = new Map<string, string>();
  for (const block of source.matchAll(opener)) {
    const body = blockBody(source, block.index + block[0].length - 1);
    for (const [, name, value] of body.matchAll(
      /(--[\w-]+)\s*:\s*([^;{}]+);/g,
    )) {
      if (name && value) variables.set(name, value.replace(/\s+/g, " ").trim());
    }
  }
  return variables;
}

/**
 * Every custom property declared in the stylesheet's `@theme` blocks, by
 * name, in source order: the palette, sizes, layers, motion and fonts, and
 * the semantic color names Tailwind makes utilities for. Namespace resets
 * such as `--color-*: initial` are left out.
 */
export function readThemeVariables(css: string): Map<string, string> {
  return declarationsIn(css, /@theme\b[^{;]*\{/g);
}

/**
 * The semantic color values, from the rule for `:root, [data-theme]` (the
 * stylesheet explains why they aren't in an `@theme` block).
 */
export function readColorValues(css: string): Map<string, string> {
  return declarationsIn(css, /:root,\s*\[data-theme\]\s*\{/g);
}

/** Variables whose names start with `prefix`, without the line-height and other `--` sub-keys. */
export function variablesWithPrefix(
  variables: ReadonlyMap<string, string>,
  prefix: string,
): [name: string, value: string][] {
  return [...variables].filter(
    ([name]) =>
      name.startsWith(prefix) && !name.slice(prefix.length).includes("--"),
  );
}

export interface ColorToken {
  name: string;
  light: string;
  dark: string;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Splits `a, b` at its top-level comma. */
function splitArguments(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === "(") depth++;
    if (character === ")") depth--;
    if (character === "," && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

/** A `var(--palette-…)` reference, followed to its six-digit hex color. */
function resolvePaletteColor(
  value: string,
  palette: ReadonlyMap<string, string>,
): string {
  const reference = /^var\((--palette-[\w-]+)\)$/.exec(value)?.[1];
  const hex = reference === undefined ? undefined : palette.get(reference);
  if (hex === undefined) {
    throw new Error(`${value} is not a palette variable.`);
  }
  if (!HEX_COLOR.test(hex)) {
    throw new Error(`${reference} is not a six-digit lowercase hex color.`);
  }
  return hex;
}

/**
 * Every `--color-*` token with its light and dark value as hex. Each must be
 * `light-dark(var(--palette-…), var(--palette-…))`; anything else throws, so
 * a token can't skip a theme or bypass the palette.
 */
export function readColorTokens(css: string): ColorToken[] {
  const palette = readThemeVariables(css);
  return variablesWithPrefix(readColorValues(css), "--color-").map(
    ([name, value]) => {
      const inner = /^light-dark\((.*)\)$/.exec(value)?.[1];
      const parts = inner === undefined ? [] : splitArguments(inner);
      const [light, dark] = parts;
      if (parts.length !== 2 || light === undefined || dark === undefined) {
        throw new Error(`${name} must be light-dark(light value, dark value).`);
      }
      return {
        name,
        light: resolvePaletteColor(light, palette),
        dark: resolvePaletteColor(dark, palette),
      };
    },
  );
}

/** WCAG 2.1 relative luminance of a six-digit hex color. */
export function relativeLuminance(hex: string): number {
  if (!HEX_COLOR.test(hex)) {
    throw new Error(`${hex} is not a six-digit hex color.`);
  }
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG 2.1 contrast ratio between two hex colors, from 1 to 21. */
export function contrastRatio(first: string, second: string): number {
  const [lighter, darker] = [
    relativeLuminance(first),
    relativeLuminance(second),
  ].sort((a, b) => b - a);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

export interface ContrastResult extends ContrastRequirement {
  theme: Theme;
  ratio: number;
  passes: boolean;
}

/** Checks every requirement in both themes. A missing token throws. */
export function checkContrast(
  tokens: readonly ColorToken[],
  requirements: readonly ContrastRequirement[] = CONTRAST_REQUIREMENTS,
): ContrastResult[] {
  const byName = new Map(tokens.map((token) => [token.name, token]));
  const find = (name: string): ColorToken => {
    const token = byName.get(name);
    if (token === undefined) throw new Error(`${name} is not a color token.`);
    return token;
  };

  return THEMES.flatMap((theme) =>
    requirements.map((requirement) => {
      const ratio = contrastRatio(
        find(requirement.foreground)[theme],
        find(requirement.background)[theme],
      );
      return {
        ...requirement,
        theme,
        ratio,
        passes: ratio >= requirement.minimum,
      };
    }),
  );
}

/** A `rem` or `px` length in CSS pixels, at the browser's default 16 px root size. */
export function toPixels(length: string): number {
  const match = /^(-?\d*\.?\d+)(rem|px)$/.exec(length);
  if (match === null) throw new Error(`${length} is not a rem or px length.`);
  const amount = Number(match[1]);
  return match[2] === "rem" ? amount * 16 : amount;
}
