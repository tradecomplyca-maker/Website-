import { expect, test } from "@playwright/test";

import { securityTxtTestEnv } from "./fixtures/security-txt-env";

// A deployment that doesn't set SECURITY_TXT_CONTACT and NEXT_PUBLIC_SITE_URL
// serves no file (P0-01, P0-02). The local test server always has them
// (playwright.config.ts).
const testsExternalServer = Boolean(process.env.PLAYWRIGHT_BASE_URL?.trim());

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

test("/.well-known/security.txt follows RFC 9116", async ({ request }) => {
  const response = await request.get("/.well-known/security.txt");
  test.skip(
    testsExternalServer && response.status() === 404,
    "security.txt isn't configured on this deployment",
  );

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("text/plain; charset=utf-8");

  const lines = (await response.text()).split("\n");
  expect(lines.pop(), "the file ends with a newline").toBe("");
  const fields = lines.map((line) => {
    const match = line.match(/^([A-Za-z-]+): (\S+)$/);
    if (match?.[1] === undefined || match[2] === undefined) {
      throw new Error(`not a security.txt field: ${JSON.stringify(line)}`);
    }
    return { name: match[1], value: match[2] };
  });
  const valuesOf = (name: string) =>
    fields.filter((field) => field.name === name).map((field) => field.value);

  const contacts = valuesOf("Contact");
  expect(contacts.length).toBeGreaterThan(0);
  for (const contact of contacts) {
    expect(contact).toMatch(/^(mailto:|https:\/\/|tel:)/);
  }

  const expires = valuesOf("Expires");
  expect(expires).toHaveLength(1);
  expect(expires[0]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  const ahead = Date.parse(expires[0] ?? "") - Date.now();
  expect(ahead).toBeGreaterThan(0);
  expect(ahead).toBeLessThan(YEAR_MS);

  expect(valuesOf("Preferred-Languages")).toEqual(["en"]);

  const canonical = valuesOf("Canonical");
  expect(canonical).toHaveLength(1);
  expect(canonical[0]).toMatch(
    /^https:\/\/[^/]+\/\.well-known\/security\.txt$/,
  );

  const policy = valuesOf("Policy");
  expect(policy).toHaveLength(1);
  expect(policy[0]).toMatch(/^https:\/\/[^/]+\/security\/disclosure$/);

  if (!testsExternalServer) {
    expect(contacts).toEqual([securityTxtTestEnv.SECURITY_TXT_CONTACT]);
    expect(canonical).toEqual([
      `${securityTxtTestEnv.NEXT_PUBLIC_SITE_URL}/.well-known/security.txt`,
    ]);
    expect(policy).toEqual([
      `${securityTxtTestEnv.NEXT_PUBLIC_SITE_URL}/security/disclosure`,
    ]);
  }
});
