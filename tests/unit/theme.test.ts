import { describe, expect, it } from "vitest";

import {
  parseThemeCookie,
  parseThemeForm,
  themeAttribute,
  themeChoiceFor,
} from "@/lib/theme";

// The theme choice (P0-14, D-024, D-032).

function form(entries: readonly (readonly [string, string])[]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe("the theme cookie", () => {
  it("reads light and dark", () => {
    expect(parseThemeCookie("light")).toBe("light");
    expect(parseThemeCookie("dark")).toBe("dark");
    expect(themeAttribute("dark")).toBe("dark");
    expect(themeChoiceFor("light")).toBe("light");
  });

  it.each([undefined, "", "system", "Dark", " dark", "dark;", "blue"])(
    "follows the system for %o",
    (value) => {
      expect(parseThemeCookie(value)).toBeNull();
      // No data-theme attribute, so the operating system's preference applies.
      expect(themeAttribute(value)).toBeUndefined();
      expect(themeChoiceFor(value)).toBe("system");
    },
  );
});

describe("parseThemeForm", () => {
  it.each(["system", "light", "dark"] as const)("reads %s", (choice) => {
    expect(parseThemeForm(form([["theme", choice]]))).toBe(choice);
  });

  it.each([
    ["no field", []],
    ["another value", [["theme", "blue"]]],
    ["an empty value", [["theme", ""]]],
    [
      "the field twice",
      [
        ["theme", "dark"],
        ["theme", "dark"],
      ],
    ],
    ["another field", [["color", "dark"]]],
  ] as const)("refuses %s", (_case, entries) => {
    expect(parseThemeForm(form(entries))).toBeNull();
  });

  it("refuses a file in place of a value", () => {
    const data = new FormData();
    data.append("theme", new Blob(["dark"]), "dark");
    expect(parseThemeForm(data)).toBeNull();
  });
});
