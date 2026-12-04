import { describe, expect, it } from "vitest";

import { initialsOf } from "@/lib/initials";

import { STRESS_NAMES } from "../fixtures/stress-content";

describe("initialsOf", () => {
  it("takes the first letters of the first and last word", () => {
    expect(initialsOf("Ada Lovelace")).toBe("AL");
    expect(initialsOf("Ada Augusta King Lovelace")).toBe("AL");
    expect(initialsOf("  grace   hopper  ")).toBe("GH");
  });

  it("uses one letter for a one-word name", () => {
    expect(initialsOf("northwind")).toBe("N");
    expect(initialsOf(STRESS_NAMES.unbroken)).toBe("A");
    expect(initialsOf(STRESS_NAMES.wide)).toBe("W");
    expect(initialsOf(STRESS_NAMES.spaced)).toBe("EA");
  });

  it("skips punctuation and words without a letter", () => {
    expect(initialsOf("(Ada) Lovelace")).toBe("AL");
    expect(initialsOf("Ada - Lovelace")).toBe("AL");
    expect(initialsOf("@northwind_labs")).toBe("N");
  });

  it("keeps accented and non-Latin letters whole", () => {
    expect(initialsOf("émile zola")).toBe("ÉZ");
    // "e" followed by a combining acute accent is one character on screen.
    expect(initialsOf("émile")).toBe("É");
    expect(initialsOf("山田 太郎")).toBe("山太");
    expect(initialsOf("Ωmega Labs")).toBe("ΩL");
  });

  it("keeps digits", () => {
    expect(initialsOf("3D Print Shop")).toBe("3S");
  });

  it("falls back to the first character when there is no letter or digit", () => {
    expect(initialsOf("—")).toBe("—");
    expect(initialsOf("")).toBe("");
  });
});
