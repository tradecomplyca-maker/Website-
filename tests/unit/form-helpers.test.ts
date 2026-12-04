import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  checkFiles,
  formatFileSize,
  matchesAccept,
  type FileFacts,
} from "@/lib/file-checks";
import {
  assertValidationMessages,
  fieldErrorText,
  requiredMessageKeys,
  type FieldValidation,
} from "@/lib/form-validation";
import {
  assertMinorUnits,
  formatMinorUnits,
  formatMinorUnitsRange,
} from "@/lib/minor-units";

import { departmentSlug, parseDepartments } from "../fixtures/departments";
import { formatMoney, STRESS_PRICES } from "../fixtures/stress-content";

// The pure helpers behind the form primitives (P0-12b, D-028): error text,
// file checks, amounts in cents, and the department list the Combobox demo
// searches.

const VALID: FieldValidation = {
  isInvalid: false,
  validationErrors: [],
  validationDetails: { valid: true },
};

function failed(
  details: FieldValidation["validationDetails"],
  errors: readonly string[] = ["Please fill out this field."],
): FieldValidation {
  return {
    isInvalid: true,
    validationErrors: errors,
    validationDetails: details,
  };
}

describe("form validation messages", () => {
  it("asks for a message per constraint the field sets", () => {
    expect(requiredMessageKeys({})).toEqual([]);
    expect(
      requiredMessageKeys({
        isRequired: true,
        type: "email",
        pattern: "[a-z]+",
        minLength: 3,
      }),
    ).toEqual(["valueMissing", "typeMismatch", "patternMismatch", "tooShort"]);
    expect(requiredMessageKeys({ type: "url" })).toEqual(["typeMismatch"]);
    expect(requiredMessageKeys({ type: "text", minLength: 0 })).toEqual([]);
  });

  it("throws, naming the component and the check, when a message is missing or blank", () => {
    expect(() =>
      assertValidationMessages({ isRequired: true }, undefined, "Input"),
    ).toThrow("The Input has no validation message for valueMissing.");
    expect(() =>
      assertValidationMessages(
        { isRequired: true, type: "email" },
        { valueMissing: "Enter your email address.", typeMismatch: "  " },
        "Input",
      ),
    ).toThrow("typeMismatch");
    expect(() =>
      assertValidationMessages(
        { isRequired: true },
        { valueMissing: "Enter a name." },
        "Input",
      ),
    ).not.toThrow();
    expect(() =>
      assertValidationMessages({}, undefined, "Switch"),
    ).not.toThrow();
  });

  it("shows nothing for a valid field", () => {
    expect(fieldErrorText(VALID, undefined, undefined)).toBeNull();
    expect(
      fieldErrorText(VALID, "  ", { valueMissing: "Enter a name." }),
    ).toBeNull();
  });

  it("prefers the caller's error, such as one from the server, even on a field the browser thinks is valid", () => {
    expect(fieldErrorText(VALID, "That name is taken.", undefined)).toBe(
      "That name is taken.",
    );
    expect(
      fieldErrorText(failed({ valueMissing: true }), "That name is taken.", {
        valueMissing: "Enter a name.",
      }),
    ).toBe("That name is taken.");
  });

  it("shows custom and server errors as they were sent", () => {
    expect(
      fieldErrorText(
        failed({ customError: true }, ["That name is taken.", "Try another."]),
        undefined,
        { valueMissing: "Enter a name." },
      ),
    ).toBe("That name is taken. Try another.");
  });

  it("translates the first failed check instead of using the browser's text", () => {
    const messages = {
      valueMissing: "Enter your email address.",
      typeMismatch: "Enter an email address like name@example.com.",
    };
    expect(
      fieldErrorText(failed({ valueMissing: true }), undefined, messages),
    ).toBe("Enter your email address.");
    expect(
      fieldErrorText(
        failed({ typeMismatch: true, tooShort: true }),
        undefined,
        messages,
      ),
    ).toBe("Enter an email address like name@example.com.");
  });

  it("falls back to the browser's text only when the caller has no message for that check", () => {
    expect(
      fieldErrorText(failed({ tooLong: true }, ["Too long."]), undefined, {
        valueMissing: "Enter a name.",
      }),
    ).toBe("Too long.");
    expect(
      fieldErrorText(failed({ badInput: true }, []), undefined, {}),
    ).toBeNull();
  });
});

function file(name: string, size: number, type = ""): FileFacts {
  return { name, size, type };
}

describe("file checks", () => {
  const ARCHIVES = [".zip", ".tar.gz", "application/zip"];

  it("matches extensions at the end of the name, ignoring case", () => {
    expect(matchesAccept(file("site.TAR.GZ", 1), ARCHIVES)).toBe(true);
    expect(matchesAccept(file("site.zip", 1), ARCHIVES)).toBe(true);
    expect(matchesAccept(file("site.gz", 1), ARCHIVES)).toBe(false);
    expect(matchesAccept(file("zip", 1), [".zip"])).toBe(false);
    // The extension alone is not a name.
    expect(matchesAccept(file(".zip", 1), [".zip"])).toBe(false);
    expect(matchesAccept(file("site.zip.exe", 1), ARCHIVES)).toBe(false);
  });

  it("matches MIME types exactly and image/* wildcards", () => {
    expect(matchesAccept(file("a", 1, "application/zip"), ARCHIVES)).toBe(true);
    expect(matchesAccept(file("a", 1, "Application/ZIP"), ARCHIVES)).toBe(true);
    expect(matchesAccept(file("a", 1, "application/zipx"), ARCHIVES)).toBe(
      false,
    );
    expect(matchesAccept(file("a.png", 1, "image/png"), ["image/*"])).toBe(
      true,
    );
    expect(
      matchesAccept(file("a.pdf", 1, "application/pdf"), ["image/*"]),
    ).toBe(false);
    // An unknown type never matches a MIME entry.
    expect(matchesAccept(file("a", 1, ""), ["image/*"])).toBe(false);
    expect(matchesAccept(file("a", 1, "image/png"), ["", "  "])).toBe(false);
  });

  it("accepts any file when nothing is listed", () => {
    expect(matchesAccept(file("anything.bin", 1))).toBe(true);
    expect(matchesAccept(file("anything.bin", 1), [])).toBe(true);
  });

  it("turns away the wrong type, then too big, then one too many, keeping order", () => {
    const files = [
      file("a.zip", 10),
      file("notes.exe", 10),
      file("big.zip", 101),
      file("b.zip", 100),
      file("c.zip", 1),
    ];
    const { accepted, rejected } = checkFiles(files, {
      accept: ARCHIVES,
      maxFileSize: 100,
      maxFiles: 3,
      existingCount: 1,
    });
    expect(accepted.map((each) => each.name)).toEqual(["a.zip", "b.zip"]);
    expect(
      rejected.map(({ file: each, reason }) => [each.name, reason]),
    ).toEqual([
      ["notes.exe", "type"],
      ["big.zip", "size"],
      ["c.zip", "count"],
    ]);
  });

  it("reports the type before the size for a file that fails both", () => {
    expect(
      checkFiles([file("huge.exe", 1_000)], {
        accept: [".zip"],
        maxFileSize: 1,
      }).rejected,
    ).toEqual([{ file: file("huge.exe", 1_000), reason: "type" }]);
  });

  it("accepts a file of exactly the largest size and has no count limit by default", () => {
    const files = Array.from({ length: 50 }, (_, index) =>
      file(`${index}.zip`, 5),
    );
    expect(checkFiles(files, { maxFileSize: 5 }).accepted).toHaveLength(50);
  });

  it("turns away every file when the list is already full", () => {
    const { accepted, rejected } = checkFiles([file("a.zip", 1)], {
      maxFileSize: 5,
      maxFiles: 2,
      existingCount: 3,
    });
    expect(accepted).toEqual([]);
    expect(rejected).toEqual([{ file: file("a.zip", 1), reason: "count" }]);
  });

  it("refuses a size limit that is not a whole number of bytes above 0", () => {
    for (const maxFileSize of [
      0,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    ]) {
      expect(
        () => checkFiles([], { maxFileSize }),
        String(maxFileSize),
      ).toThrow("maxFileSize");
    }
  });

  it("formats sizes in decimal units with at most one decimal", () => {
    expect(formatFileSize(0, "en-US")).toBe("0 byte");
    expect(formatFileSize(999, "en-US")).toBe("999 byte");
    expect(formatFileSize(1_000, "en-US")).toBe("1 kB");
    expect(formatFileSize(950_000, "en-US")).toBe("950 kB");
    expect(formatFileSize(18_400_000, "en-US")).toBe("18.4 MB");
    expect(formatFileSize(500_000_000, "en-US")).toBe("500 MB");
    expect(formatFileSize(1_500_000_000, "en-US")).toBe("1.5 GB");
    expect(formatFileSize(2_000_000_000_000, "en-US")).toBe("2 TB");
  });

  it("moves up a unit instead of showing 1,000 of the smaller one", () => {
    expect(formatFileSize(999_960, "en-US")).toBe("1 MB");
    expect(formatFileSize(999_940, "en-US")).toBe("999.9 kB");
  });

  it("formats sizes for the locale", () => {
    expect(formatFileSize(1_500_000, "de-DE")).toBe("1,5 MB");
  });

  it("refuses sizes that are not whole numbers of bytes", () => {
    for (const bytes of [-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 2]) {
      expect(() => formatFileSize(bytes), String(bytes)).toThrow(
        "not a whole number of bytes",
      );
    }
  });
});

describe("amounts in minor units", () => {
  it("formats cents exactly as the stress fixtures do", () => {
    for (const price of STRESS_PRICES) {
      expect(formatMinorUnits(price.amountMinor, price.currency, "en-US")).toBe(
        formatMoney(price),
      );
    }
    expect(formatMinorUnits(9_999_999, "USD", "en-US")).toBe("$99,999.99");
    expect(formatMinorUnits(0, "USD", "en-US")).toBe("$0.00");
    expect(formatMinorUnits(-1_234, "USD", "en-US")).toBe("-$12.34");
    expect(formatMinorUnits(5, "USD", "en-US")).toBe("$0.05");
  });

  it("uses each currency's own fraction digits", () => {
    expect(formatMinorUnits(1_234, "JPY", "en-US")).toBe("¥1,234");
    expect(formatMinorUnits(1_234, "BHD", "en-US")).toBe("BHD\u00a01.234");
    expect(formatMinorUnits(1_234, "EUR", "de-DE")).toBe("12,34\u00a0€");
  });

  it("keeps amounts past what a float holds exactly", () => {
    expect(formatMinorUnits(BigInt("900719925474099312"), "USD", "en-US")).toBe(
      "$9,007,199,254,740,993.12",
    );
  });

  it("formats a range the way the locale writes ranges", () => {
    expect(formatMinorUnitsRange(1_000, 25_000, "USD", "en-US")).toBe(
      "$10.00 – $250.00",
    );
    expect(formatMinorUnitsRange(0, 9_999_999, "USD", "en-US")).toBe(
      "$0.00 – $99,999.99",
    );
  });

  it("refuses amounts that are not whole numbers of minor units", () => {
    for (const amount of [
      12.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      2 ** 53,
    ]) {
      expect(() => formatMinorUnits(amount, "USD"), String(amount)).toThrow(
        "whole number of minor units",
      );
      expect(
        () => formatMinorUnitsRange(0, amount, "USD"),
        String(amount),
      ).toThrow("whole number of minor units");
    }
    expect(() => assertMinorUnits(1.1, "The lowest price")).toThrow(
      "The lowest price must be a whole number",
    );
    expect(() => assertMinorUnits(100, "The lowest price")).not.toThrow();
  });
});

describe("departments fixture", () => {
  const markdown = readFileSync(
    path.resolve(import.meta.dirname, "../../docs/CATEGORIES.md"),
    "utf8",
  );

  it("reads all 41 departments from docs/CATEGORIES.md, each with a unique slug", () => {
    const departments = parseDepartments(markdown);
    expect(departments).toHaveLength(41);
    const slugs = departments.map((department) => department.slug);
    expect(new Set(slugs).size).toBe(41);
    for (const department of departments) {
      expect(department.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(department.subcategories.length, department.name).toBeGreaterThan(
        0,
      );
    }
  });

  it("makes URL-safe slugs", () => {
    expect(departmentSlug("Game development")).toBe("game-development");
    expect(departmentSlug("AI agents & MCP servers")).toBe(
      "ai-agents-mcp-servers",
    );
  });

  it("skips a bulleted section and reads a list after a sentence", () => {
    expect(
      parseDepartments(
        [
          "## Games (2)",
          "Things to play.",
          "",
          "Board games · Card games",
          "## Additions to existing departments (1)",
          "- Games: Puzzles",
        ].join("\n"),
      ),
    ).toEqual([
      {
        name: "Games",
        slug: "games",
        subcategories: ["Board games", "Card games"],
      },
    ]);
  });

  it("throws when a count doesn't match its list or a section has no single list", () => {
    expect(() =>
      parseDepartments("## Games (3)\nBoard games · Card games"),
    ).toThrow('"Games" says 3 subcategories but lists 2.');
    expect(() => parseDepartments("## Games (2)\nNo list here.")).toThrow(
      "no single list",
    );
    expect(() => parseDepartments("## Games (2)\nA · B\nC · D")).toThrow(
      "no single list",
    );
  });
});
