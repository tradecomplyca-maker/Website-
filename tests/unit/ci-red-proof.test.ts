import { expect, test } from "vitest";

// Temporary: proves CI turns red on a failing test (P0-06a "done when"). Reverted in the next commit.
test("deliberately fails", () => {
  expect(1 + 1).toBe(3);
});
