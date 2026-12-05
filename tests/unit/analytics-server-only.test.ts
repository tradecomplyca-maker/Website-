import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Analytics runs only on the server (P10-07, D-034): every module marks
// itself with `server-only`, which fails the Next.js build when a Client
// Component reaches it, so the project key and the event checks never ship
// to a browser.

const ANALYTICS_DIR = path.resolve(
  import.meta.dirname,
  "../../src/server/analytics",
);

describe("the analytics modules", () => {
  const modules = readdirSync(ANALYTICS_DIR).filter((name) =>
    name.endsWith(".ts"),
  );

  it("are found", () => {
    expect(modules).toContain("index.ts");
    expect(modules.length).toBeGreaterThanOrEqual(8);
  });

  it.each(modules)("%s imports server-only before anything else", (name) => {
    const source = readFileSync(path.join(ANALYTICS_DIR, name), "utf8");
    const firstImport = source.match(/^import\s.*$/m)?.[0];
    expect(firstImport).toBe('import "server-only";');
  });

  it.each(modules)("%s uses no analytics SDK or browser script", (name) => {
    const source = readFileSync(path.join(ANALYTICS_DIR, name), "utf8");
    expect(source).not.toMatch(/from\s+["'](?:posthog|@posthog)/);
    expect(source).not.toMatch(/<script|next\/script/);
  });
});
