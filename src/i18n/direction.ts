// Text direction for a locale (P0-13, D-031), for `<html dir>`. Pure, so the
// unit tests can check right-to-left locales before any ships. React Aria's
// I18nProvider works out the same direction for its own components.

export type TextDirection = "ltr" | "rtl";

// Scripts written right to left, by their ISO 15924 code: Arabic, Hebrew,
// Syriac, Thaana, N'Ko, Adlam, Hanifi Rohingya, Mandaic, Samaritan, Mende
// Kikakui and Yezidi.
const RTL_SCRIPTS = new Set([
  "Arab",
  "Hebr",
  "Syrc",
  "Thaa",
  "Nkoo",
  "Adlm",
  "Rohg",
  "Mand",
  "Samr",
  "Mend",
  "Yezi",
]);

/**
 * `rtl` when the locale's script is written right to left. The script is
 * the one the locale names (`az-Arab`) or else its likely one (`ar` is
 * Arabic script, `ku` Latin), from the runtime's locale data. Anything that
 * isn't a valid locale is `ltr`.
 */
export function localeDirection(locale: string): TextDirection {
  let script: string | undefined;
  try {
    script = new Intl.Locale(locale).maximize().script;
  } catch {
    return "ltr";
  }
  return script !== undefined && RTL_SCRIPTS.has(script) ? "rtl" : "ltr";
}
