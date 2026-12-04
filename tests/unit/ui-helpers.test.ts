import { describe, expect, it } from "vitest";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

describe("cx", () => {
  it("joins class names and skips empty ones", () => {
    expect(cx("a", false, "b", null, undefined, "", "c")).toBe("a b c");
    expect(cx()).toBe("");
  });
});

describe("requireText", () => {
  it("returns text that has content", () => {
    expect(requireText("Close", "label")).toBe("Close");
    expect(requireText(" Close ", "label")).toBe(" Close ");
  });

  it("throws on empty or blank text, naming what is missing", () => {
    expect(() => requireText("", "The IconButton aria-label")).toThrow(
      /The IconButton aria-label is empty/,
    );
    expect(() => requireText(" \n\t", "A label")).toThrow(/A label is empty/);
  });
});
