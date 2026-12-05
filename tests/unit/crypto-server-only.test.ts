import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// Field encryption can't be imported from client code (P1-13, D-033), by two
// independent checks: every module marks itself with `server-only`, which
// fails the Next.js build when a Client Component reaches it, and lint
// allows imports of src/server/crypto only inside src/server.

const ROOT = path.resolve(import.meta.dirname, "../..");
const CRYPTO_DIR = path.join(ROOT, "src/server/crypto");

describe("the server-only marker", () => {
  const modules = readdirSync(CRYPTO_DIR).filter((name) =>
    name.endsWith(".ts"),
  );

  it("finds the modules", () => {
    expect(modules).toContain("index.ts");
    expect(modules.length).toBeGreaterThanOrEqual(7);
  });

  it.each(modules)("%s imports server-only before anything else", (name) => {
    const source = readFileSync(path.join(CRYPTO_DIR, name), "utf8");
    const firstImport = source.match(/^import\s.*$/m)?.[0];
    expect(firstImport).toBe('import "server-only";');
  });

  it("throws outside server code, as in a Client Component bundle", () => {
    // Resolved without the react-server condition, as Next.js resolves it
    // for client code, the package's export is a module that throws.
    const require = createRequire(import.meta.url);
    expect(() => require("next/dist/compiled/server-only")).toThrow(
      /cannot be imported from a Client Component/,
    );
  });
});

// Loading the full lint config takes a moment on a cold CI runner.
describe("the lint rule", { timeout: 30_000 }, () => {
  const eslint = new ESLint({ cwd: ROOT });

  async function restrictedImports(
    filePath: string,
    code: string,
  ): Promise<string[]> {
    const [result] = await eslint.lintText(code, {
      filePath: path.join(ROOT, filePath),
    });
    return (result?.messages ?? [])
      .filter(({ ruleId }) => ruleId === "no-restricted-imports")
      .map(({ message }) => message);
  }

  const CRYPTO_MESSAGE = /only in src\/server.*D-033/;

  it.each([
    [
      "a Client Component",
      "src/components/features/seller-card.tsx",
      '"use client";\nimport { decryptField } from "@/server/crypto";\nexport const f = decryptField;\n',
    ],
    [
      "a page",
      "src/app/[locale]/sell/page.tsx",
      'import { decryptField } from "@/server/crypto";\nexport const f = decryptField;\n',
    ],
    [
      "a module inside the folder",
      "src/app/[locale]/sell/actions.ts",
      'import { encryptField } from "@/server/crypto/field";\nexport const f = encryptField;\n',
    ],
    [
      "a relative path",
      "src/app/[locale]/sell/actions.ts",
      'import { encryptField } from "../../../server/crypto";\nexport const f = encryptField;\n',
    ],
    [
      "a shared helper",
      "src/lib/seller.ts",
      'import { SensitiveValue } from "@/server/crypto";\nexport const f = SensitiveValue;\n',
    ],
    [
      "the browser's monitoring code",
      "src/lib/monitoring/scrub-extra.ts",
      'import { REDACTED } from "@/server/crypto";\nexport const f = REDACTED;\n',
    ],
  ])("rejects an import from %s", async (_, filePath, code) => {
    const messages = await restrictedImports(filePath, code);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(CRYPTO_MESSAGE);
  });

  it("rejects it from the browser's entry point", async () => {
    const messages = await restrictedImports(
      "src/instrumentation-client.ts",
      'import { REDACTED } from "@/server/crypto";\nexport const f = REDACTED;\n',
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/Browser code never imports src\/server/);
  });

  it("allows it in server code", async () => {
    expect(
      await restrictedImports(
        "src/server/sellers/profile.ts",
        'import { decryptField } from "@/server/crypto";\nexport const f = decryptField;\n',
      ),
    ).toEqual([]);
  });

  it("still keeps Sentry inside the monitoring folders", async () => {
    const sentry =
      'import * as Sentry from "@sentry/nextjs";\nexport const s = Sentry;\n';
    for (const filePath of [
      "src/components/features/seller-card.tsx",
      "src/server/sellers/profile.ts",
    ]) {
      const messages = await restrictedImports(filePath, sentry);
      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatch(/reportError from @\/server\/monitoring/);
    }
    expect(
      await restrictedImports("src/server/monitoring/extra.ts", sentry),
    ).toEqual([]);
    expect(
      await restrictedImports("src/lib/monitoring/extra.ts", sentry),
    ).toEqual([]);
  });
});
