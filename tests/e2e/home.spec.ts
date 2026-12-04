import { expect, test, type ConsoleMessage } from "@playwright/test";

// Browsers request /favicon.ico on their own when a page links no icon. The
// app has no icon until the brand exists (P0-01, P0-11); remove this exception
// when the icon is added.
function isMissingFaviconRequest(message: ConsoleMessage): boolean {
  return message.location().url.endsWith("/favicon.ico");
}

test("home page loads as a described English document without console errors", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !isMissingFaviconRequest(message)) {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    consoleErrors.push(error.message);
  });

  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /\S/,
  );
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("responses don't advertise the framework", async ({ request }) => {
  const response = await request.get("/");

  expect(response.status()).toBe(200);
  expect(response.headers()["x-powered-by"]).toBeUndefined();
});
