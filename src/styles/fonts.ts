import localFont from "next/font/local";

// The two font families (P0-11, D-024), self-hosted: next/font copies the
// files into the build and serves them from this site's own origin, which
// is all the Content Security Policy allows (font-src 'self'). No request
// goes to a font service at build time or in the browser. The files come
// from the @fontsource-variable packages, so the lockfile pins them; both
// fonts are under the SIL Open Font License 1.1.
//
// Each is a variable font in one file for the Latin subset. The stylesheet
// limits the weights to 400, 500 and 600 (src/styles/globals.css).

/** Inter, for all text. Preloaded on every page. */
export const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "400 600",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
  // A fallback face built from Arial with Inter's metrics (size-adjust and
  // ascent, descent and line-gap overrides), so text keeps its size when
  // Inter arrives and the page doesn't shift.
  adjustFontFallback: "Arial",
});

/**
 * JetBrains Mono, for code, keys and hashes, where 0 and O or 1, l and I
 * must never be confused. Not preloaded: most pages show no code, and the
 * file loads as soon as a page does.
 */
export const jetbrainsMono = localFont({
  src: "../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  weight: "400 600",
  style: "normal",
  display: "swap",
  variable: "--font-jetbrains-mono",
  preload: false,
  // next/font can only shape a fallback from Arial or Times New Roman, both
  // proportional. System monospace fonts have nearly the same character
  // width (0.6 em), so they shift the text less than a resized Arial would;
  // `--font-mono` in src/styles/globals.css lists them.
  adjustFontFallback: false,
});
