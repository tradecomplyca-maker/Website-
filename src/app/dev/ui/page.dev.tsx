import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import {
  RISK_LEVELS,
  THEMES,
  TEXT_CONTRAST,
  checkContrast,
  readColorTokens,
  readThemeVariables,
  toPixels,
  variablesWithPrefix,
  type ContrastResult,
  type Theme,
} from "@/lib/design-tokens";

import { parseDepartments } from "../../../../tests/fixtures/departments";
import { ComponentGallery } from "./component-gallery";
import styles from "./gallery.module.css";

// The design token and component gallery (P0-11, P0-12a, P0-12b): every
// token from src/styles/globals.css, read from the file on each request,
// and every UI primitive from src/components/ui (./component-gallery.tsx),
// in the light and the dark theme side by side. The Combobox demo searches
// the departments in docs/CATEGORIES.md, also read on each request.
//
// Development only. The `.dev.tsx` name makes it a route under `next dev`
// and nothing at all in a production build (next.config.ts), so /dev/ui
// answers 404 there and its code is never deployed. It is a developer tool,
// not part of the product, so its labels come from the token names and its
// few headings are not translated.

export const metadata: Metadata = {
  title: "Design tokens and components",
  robots: { index: false, follow: false },
};

const STYLESHEET = path.join(process.cwd(), "src/styles/globals.css");
const CATEGORIES = path.join(process.cwd(), "docs/CATEGORIES.md");

const SPACING_STEPS = [1, 2, 3, 4, 6, 8, 12, 16];

const SAMPLE_TEXT = "Scanned before listing: 0O 1lI 5S 8B, $1,299.00";

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function cssVariable(name: string): string {
  return `var(${name})`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `tokens-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={styles.section}>
      <h2 id={id} className={styles.heading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function isTextPair(result: ContrastResult): boolean {
  return result.minimum >= TEXT_CONTRAST;
}

/**
 * A text pair is drawn as text. A non-text pair (3:1: fills, focus rings,
 * control edges) is drawn as a 2 px edge, never as text, because those
 * colors are not meant for text and some fail 4.5:1 as text.
 */
function ContrastSample({ result }: { result: ContrastResult }) {
  return (
    <span
      className={styles.sample}
      style={{ backgroundColor: cssVariable(result.background) }}
    >
      {isTextPair(result) ? (
        <span style={{ color: cssVariable(result.foreground) }}>Aa</span>
      ) : (
        <span
          aria-hidden="true"
          className={styles.edgeSample}
          style={{ borderColor: cssVariable(result.foreground) }}
        />
      )}
    </span>
  );
}

/**
 * A table that scrolls sideways on a narrow screen. It takes focus, so
 * keyboard users can scroll it too, and is named for screen readers.
 */
function ScrollBox({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={styles.scroll}
    >
      {children}
    </div>
  );
}

function ValueTable({
  label,
  rows,
  unit,
}: {
  label: string;
  rows: [name: string, value: string][];
  unit?: (value: string) => string;
}) {
  return (
    <ScrollBox label={label}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Token</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}>
              <td>
                <code className={styles.code}>{name}</code>
              </td>
              <td>
                <code className={styles.code}>{value}</code>
                {unit ? ` (${unit(value)})` : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollBox>
  );
}

export default async function DesignTokenGalleryPage() {
  // next.config.ts already keeps this file out of production builds; this
  // guard keeps it closed even if that setting changes.
  if (process.env.NODE_ENV === "production") notFound();

  const stylesheet = await readFile(STYLESHEET, "utf8");
  const departments = parseDepartments(await readFile(CATEGORIES, "utf8")).map(
    ({ slug, name }) => ({ id: slug, label: name }),
  );
  const variables = readThemeVariables(stylesheet);
  const colors = readColorTokens(stylesheet);
  const contrast = checkContrast(colors);
  const textSizes = variablesWithPrefix(variables, "--text-");
  const fonts = variablesWithPrefix(variables, "--font-").filter(
    ([name]) => !name.startsWith("--font-weight-"),
  );
  const weights = variablesWithPrefix(variables, "--font-weight-");
  const spacing = variables.get("--spacing") ?? "0";
  const zIndexes = variablesWithPrefix(variables, "--z-index-").sort(
    ([, a], [, b]) => Number(a) - Number(b),
  );
  const px = (value: string) => `${toPixels(value)} px`;

  const themePanel = (theme: Theme) => {
    const headingId = `theme-${theme}`;
    return (
      <section
        key={theme}
        data-theme={theme}
        aria-labelledby={headingId}
        className={styles.theme}
      >
        <h2 id={headingId} className={styles.heading}>
          {capitalize(theme)} theme
        </h2>

        <h3 className={styles.subheading}>Colors</h3>
        <ScrollBox label={`Colors, ${theme} theme`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Swatch</th>
                <th scope="col">Token</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {colors.map((token) => (
                <tr key={token.name}>
                  <td>
                    <span
                      className={styles.swatch}
                      style={{ backgroundColor: cssVariable(token.name) }}
                    />
                  </td>
                  <td>
                    <code className={styles.code}>{token.name}</code>
                  </td>
                  <td>
                    <code className={styles.code}>{token[theme]}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>

        <h3 className={styles.subheading}>Contrast</h3>
        <ScrollBox label={`Contrast, ${theme} theme`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Sample</th>
                <th scope="col">Foreground on background</th>
                <th scope="col">Ratio</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {contrast
                .filter((result) => result.theme === theme)
                .map((result) => (
                  <tr key={`${result.foreground} ${result.background}`}>
                    <td>
                      <ContrastSample result={result} />
                    </td>
                    <td>
                      <code className={styles.code}>{result.foreground}</code>
                      {" on "}
                      <code className={styles.code}>{result.background}</code>
                    </td>
                    <td>
                      {result.ratio.toFixed(2)}:1 (needs {result.minimum}:1{" "}
                      {isTextPair(result)
                        ? "as text"
                        : "as a fill, ring or edge"}
                      )
                    </td>
                    <td>{result.passes ? "Pass" : "Fail"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </ScrollBox>

        <h3 className={styles.subheading}>Risk levels</h3>
        <ul className={styles.badges}>
          {RISK_LEVELS.map((level) => (
            <li
              key={level}
              className={styles.badge}
              style={{
                color: cssVariable(`--color-risk-${level}-fg`),
                backgroundColor: cssVariable(`--color-risk-${level}-bg`),
              }}
            >
              {capitalize(level)} risk
            </li>
          ))}
        </ul>

        <h3 className={styles.subheading}>Type scale</h3>
        <div className={styles.stack}>
          {textSizes.map(([name, size]) => (
            <p
              key={name}
              className={styles.typeSample}
              style={{
                fontSize: cssVariable(name),
                lineHeight: cssVariable(`${name}--line-height`),
              }}
            >
              {px(size)} / {px(variables.get(`${name}--line-height`) ?? "0px")}
              {" · "}
              {SAMPLE_TEXT}
            </p>
          ))}
        </div>
      </section>
    );
  };

  return (
    <main className={styles.page}>
      <div className={styles.intro}>
        <h1 className={styles.title}>Design tokens and components</h1>
        <p className={styles.muted}>
          Read from <code className={styles.code}>src/styles/globals.css</code>{" "}
          on every request. Development only: production builds answer 404.
        </p>
      </div>

      <div className={styles.themes}>{THEMES.map(themePanel)}</div>

      <Section title="Fonts and weights">
        {fonts.map(([font]) => (
          <div key={font} className={styles.stack}>
            <code className={styles.code}>{font}</code>
            {weights.map(([weight, value]) => (
              <p
                key={weight}
                className={styles.typeSample}
                style={{
                  fontFamily: cssVariable(font),
                  fontWeight: cssVariable(weight),
                }}
              >
                {value} · {SAMPLE_TEXT}
              </p>
            ))}
          </div>
        ))}
      </Section>

      <Section title="Spacing">
        <p className={styles.muted}>
          <code className={styles.code}>--spacing</code> is {px(spacing)}.
          Utilities use whole steps of it.
        </p>
        <div className={styles.stack}>
          {SPACING_STEPS.map((step) => (
            <div key={step} className={styles.stack}>
              <span>
                {step} × {px(spacing)} = {step * toPixels(spacing)} px
              </span>
              <span
                className={styles.bar}
                style={{ inlineSize: `calc(var(--spacing) * ${step})` }}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Radius, borders and shadows">
        <div className={styles.boxes}>
          {[
            ...variablesWithPrefix(variables, "--radius"),
            ...variablesWithPrefix(variables, "--shadow-"),
          ].map(([name, value]) => (
            <div key={name} className={styles.stack}>
              <span
                className={styles.box}
                style={
                  name.startsWith("--shadow-")
                    ? { boxShadow: cssVariable(name) }
                    : { borderRadius: cssVariable(name) }
                }
              />
              <code className={styles.code}>
                {name}: {value}
              </code>
            </div>
          ))}
        </div>
        <ValueTable
          label="Border and focus ring widths"
          rows={[
            ...variablesWithPrefix(variables, "--border-width"),
            ...variablesWithPrefix(variables, "--focus-ring-"),
          ]}
        />
      </Section>

      <Section title="Layers (z-index)">
        <ValueTable label="Layers" rows={zIndexes} />
      </Section>

      <Section title="Breakpoints and content width">
        <ValueTable
          label="Breakpoints and content width"
          rows={[
            ...variablesWithPrefix(variables, "--breakpoint-"),
            ...variablesWithPrefix(variables, "--container-content"),
          ]}
          unit={px}
        />
      </Section>

      <Section title="Motion">
        <ValueTable
          label="Motion"
          rows={[
            ...variablesWithPrefix(variables, "--transition-duration-"),
            ...variablesWithPrefix(variables, "--ease-"),
            ...variablesWithPrefix(variables, "--default-transition-"),
          ]}
        />
        <p className={styles.muted}>
          None when the user prefers reduced motion.
        </p>
      </Section>

      <ComponentGallery departments={departments} />
    </main>
  );
}
