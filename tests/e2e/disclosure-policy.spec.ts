import { expect, test } from "@playwright/test";

import { securityTxtTestEnv } from "./fixtures/security-txt-env";

// The vulnerability disclosure policy page (P11-07, D-037). Its address is
// security.txt's Policy field; the security.txt test checks that field.
const PATH = "/security/disclosure";

// A deployment may not set SECURITY_TXT_CONTACT yet (P0-01, P0-02). The local
// test server always has it (playwright.config.ts).
const testsExternalServer = Boolean(process.env.PLAYWRIGHT_BASE_URL?.trim());

test("the disclosure policy page lists the security contacts", async ({
  page,
}) => {
  const response = await page.goto(PATH);
  expect(response?.status()).toBe(200);

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Vulnerability disclosure policy",
    }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Vulnerability disclosure policy");
  for (const heading of [
    "If you follow this policy",
    "Guidelines",
    "Testing that isn't allowed",
    "What's in scope",
    "How to report",
    "What you can expect from us",
  ]) {
    await expect(
      page.getByRole("heading", { level: 2, name: heading }),
    ).toBeVisible();
  }
  await expect(page.locator("time")).toHaveAttribute(
    "datetime",
    /^\d{4}-\d{2}-\d{2}$/,
  );

  const reporting = page.locator("section", {
    has: page.getByRole("heading", { name: "How to report" }),
  });
  if (testsExternalServer) {
    // Either the configured contacts or the pre-launch sentence.
    await expect(
      reporting
        .getByRole("link")
        .or(reporting.getByText(/will be listed here/)),
    ).not.toHaveCount(0);
    return;
  }
  const contact = securityTxtTestEnv.SECURITY_TXT_CONTACT;
  await expect(reporting.getByRole("link")).toHaveCount(1);
  await expect(reporting.getByRole("link")).toHaveAttribute("href", contact);
  await expect(reporting.getByRole("link")).toHaveText(
    contact.replace(/^mailto:/, ""),
  );
});
