// The department names from docs/CATEGORIES.md, for the Combobox demo on
// the dev-only /dev/ui gallery (P0-12b): a realistic long list to search.
// Test and development data only. The app reads categories from the
// `categories` table (CLAUDE.md, coding rules), which `npm run
// seed:categories` loads from the same file; nothing in src/components
// hard-codes them.

/** One department and its subcategories, as listed in docs/CATEGORIES.md. */
export interface Department {
  /** The heading without its count, such as "Game development". */
  readonly name: string;
  /** A URL-safe key made from the name, such as "game-development". */
  readonly slug: string;
  readonly subcategories: readonly string[];
}

/** "Game development (42)": a heading with its subcategory count. */
const DEPARTMENT_HEADING = /^## (.+?) \((\d+)\)\s*$/;

export function departmentSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Reads the departments out of docs/CATEGORIES.md. A department is a
 * second-level heading with a count, whose section lists its subcategories
 * on one line separated by " · ", sometimes after a sentence about them. A
 * counted heading whose section is a bulleted list ("Additions to existing
 * departments") adds to other departments and is not one itself. Throws
 * when a count doesn't match its list, so an edit that breaks the file's
 * format is caught.
 */
export function parseDepartments(markdown: string): Department[] {
  const lines = markdown.split(/\r?\n/);
  const departments: Department[] = [];
  lines.forEach((line, index) => {
    const heading = DEPARTMENT_HEADING.exec(line);
    if (heading === null) return;
    const [, name = "", count = "0"] = heading;
    const end = lines.findIndex(
      (next, nextIndex) => nextIndex > index && next.startsWith("#"),
    );
    const section = lines
      .slice(index + 1, end === -1 ? undefined : end)
      .map((next) => next.trim())
      .filter((next) => next !== "");
    if (section.some((next) => next.startsWith("- "))) return;

    const lists = section.filter((next) => next.includes(" · "));
    if (lists.length !== 1 || lists[0] === undefined) {
      throw new Error(`"${name}" has no single list of subcategories.`);
    }
    const subcategories = lists[0].split(" · ").map((item) => item.trim());
    if (subcategories.length !== Number(count)) {
      throw new Error(
        `"${name}" says ${count} subcategories but lists ${subcategories.length}.`,
      );
    }
    departments.push({ name, slug: departmentSlug(name), subcategories });
  });
  return departments;
}
