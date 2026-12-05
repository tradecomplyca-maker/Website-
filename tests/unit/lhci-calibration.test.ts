import { describe, expect, it } from "vitest";

import {
  MAX_MULTIPLIER,
  MIN_MULTIPLIER,
  slowdownFor,
} from "../../scripts/lhci-calibrated.mjs";

describe("slowdownFor", () => {
  it("keeps Lighthouse's 4x for the middle of the high-end desktop range", () => {
    expect(slowdownFor(1750)).toBe(4);
  });

  it("slows a faster runner down more, to the same phone", () => {
    // GitHub's runners for public repositories measure about 3,300.
    expect(slowdownFor(3300)).toBe(7.54);
  });

  it("slows a slower runner down less", () => {
    expect(slowdownFor(875)).toBe(2);
  });

  it("stays within its bounds on extreme machines", () => {
    expect(slowdownFor(100)).toBe(MIN_MULTIPLIER);
    expect(slowdownFor(100_000)).toBe(MAX_MULTIPLIER);
  });

  it("refuses a missing or nonsensical benchmark", () => {
    expect(() => slowdownFor(0)).toThrow(RangeError);
    expect(() => slowdownFor(-5)).toThrow(RangeError);
    expect(() => slowdownFor(Number.NaN)).toThrow(RangeError);
    expect(() => slowdownFor(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
