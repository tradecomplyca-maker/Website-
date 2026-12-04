import { createServer, type IncomingHttpHeaders, type Server } from "node:http";

import { expect, test, type Page } from "@playwright/test";

import {
  MONITORING_PROJECT_ID,
  MONITORING_PUBLIC_KEY,
  MONITORING_RECEIVER_PORT,
  MONITORING_TEST_RELEASE,
} from "./fixtures/monitoring-env";

// Error monitoring end to end (P0-09a, D-025), on the production build. The
// build's DSN points at a receiver this file runs on this machine in place of
// Sentry (fixtures/monitoring-env.ts), so the tests see exactly what Sentry
// would get: from the browser through the same-origin tunnel, and from the
// server directly.

interface ReceivedEnvelope {
  path: string;
  /** The public key in the request's query, which Sentry authenticates with. */
  sentryKey: string | null;
  /** Headers of the request that delivered it. */
  headers: IncomingHttpHeaders;
  raw: string;
  items: Array<{ type: unknown; payload: unknown }>;
}

const received: ReceivedEnvelope[] = [];
let receiver: Server | undefined;

/** Splits an envelope of JSON items: a header line, then a header and a payload line per item. */
function parseItems(raw: string): ReceivedEnvelope["items"] {
  const lines = raw.split("\n").filter((line) => line !== "");
  const items: ReceivedEnvelope["items"] = [];
  for (let index = 1; index + 1 < lines.length; index += 2) {
    const itemHeader: unknown = JSON.parse(lines[index] ?? "");
    const payload: unknown = JSON.parse(lines[index + 1] ?? "");
    const type =
      typeof itemHeader === "object" &&
      itemHeader !== null &&
      "type" in itemHeader
        ? itemHeader.type
        : undefined;
    items.push({ type, payload });
  }
  return items;
}

async function waitForEvent(marker: string): Promise<{
  envelope: ReceivedEnvelope;
  event: unknown;
}> {
  const find = () => received.find((envelope) => envelope.raw.includes(marker));
  await expect.poll(() => find() !== undefined, { timeout: 15_000 }).toBe(true);
  const envelope = find();
  const event = envelope?.items.find((item) => item.type === "event")?.payload;
  if (envelope === undefined || event === undefined) {
    throw new Error(`no event with "${marker}" arrived`);
  }
  return { envelope, event };
}

async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => "__next_f" in window && "next" in window, {
    timeout: 10_000,
  });
}

/** Throws an uncaught error in the page, outside any handler, as a bug would. */
async function throwInPage(page: Page, message: string): Promise<void> {
  await page.evaluate((text) => {
    setTimeout(() => {
      throw new Error(text);
    });
  }, message);
}

/** Waits for the next report the page sends through the tunnel. */
function nextTunnelResponse(page: Page) {
  return page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/monitoring",
  );
}

// A made-up Stripe secret key, pieced together when the test runs so the
// secret scanner in CI (gitleaks) doesn't report it.
const FAKE_STRIPE_KEY = ["sk_test_", "51Habc0123456789ABCDEF"].join("");

// Values the reports must never contain.
const PERSONAL = [
  "jane",
  "example.com",
  "session=abc123",
  "sk_test_51Habc",
  "abc.def.ghi",
];

function expectNothingPersonal(envelope: ReceivedEnvelope): void {
  for (const value of PERSONAL) {
    expect(envelope.raw, `report contains ${value}`).not.toContain(value);
  }
}

// Set when the suite runs against a deployment, such as a Vercel preview,
// whose reports go to the real Sentry project instead of the receiver.
const testsDeployment = Boolean(process.env.PLAYWRIGHT_BASE_URL);

test.describe("error monitoring", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    if (testsDeployment) {
      return;
    }
    receiver = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        const url = new URL(request.url ?? "/", "http://receiver");
        received.push({
          path: url.pathname,
          sentryKey: url.searchParams.get("sentry_key"),
          headers: request.headers,
          raw,
          items: parseItems(raw),
        });
        response.writeHead(200, { "content-type": "application/json" });
        response.end("{}");
      });
    });
    const server = receiver;
    await new Promise<void>((resolve) =>
      server.listen(MONITORING_RECEIVER_PORT, resolve),
    );
  });

  test.afterAll(async () => {
    const server = receiver;
    if (server !== undefined) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test.describe("reports", () => {
    // The receiver only exists next to the local build.
    test.skip(
      testsDeployment,
      "needs the local build, which reports to this file's receiver",
    );

    test("a browser error reaches Sentry through the same-origin tunnel, tagged and scrubbed", async ({
      page,
    }) => {
      const requestedUrls: string[] = [];
      page.on("request", (request) => requestedUrls.push(request.url()));

      await page.goto("/?email=jane@example.com#access_token=abc.def.ghi");
      await waitForHydration(page);

      // Until an error happens, nothing is loaded or sent.
      expect(await page.evaluate(() => "__SENTRY__" in window)).toBe(false);
      expect(
        requestedUrls.filter((url) => url.includes("/api/monitoring")),
      ).toEqual([]);

      // No script every page loads holds the release: it changes with every
      // deploy, and returning visitors would download that script again.
      const scriptsBeforeError = requestedUrls.filter((url) =>
        new URL(url).pathname.endsWith(".js"),
      );
      expect(scriptsBeforeError.length).toBeGreaterThan(3);
      for (const url of scriptsBeforeError) {
        const source = await (await page.request.get(url)).text();
        expect(source.includes(MONITORING_TEST_RELEASE), url).toBe(false);
      }
      // No trace meta tags either: there is no tracing (D-025).
      expect(
        await page
          .locator('meta[name="sentry-trace"], meta[name="baggage"]')
          .count(),
      ).toBe(0);

      const tunnelResponse = nextTunnelResponse(page);
      await throwInPage(
        page,
        `Test browser error for jane@example.com with ${FAKE_STRIPE_KEY}`,
      );
      expect((await tunnelResponse).status()).toBe(200);

      const { envelope, event } = await waitForEvent("Test browser error");
      expect(envelope.path).toBe(`/api/${MONITORING_PROJECT_ID}/envelope/`);
      expect(envelope.sentryKey).toBe(MONITORING_PUBLIC_KEY);
      expect(event).toMatchObject({
        release: MONITORING_TEST_RELEASE,
        environment: "preview",
        platform: "javascript",
        exception: {
          values: [
            {
              type: "Error",
              value: "Test browser error for [email] with [key]",
              mechanism: { type: "onerror", handled: false },
            },
          ],
        },
        // The page's address without its query and fragment, which held
        // the email address and the token.
        request: { url: `${new URL(page.url()).origin}/` },
      });
      expect(event).not.toHaveProperty("user");
      expectNothingPersonal(envelope);

      // The tunnel passed on the body and nothing of the visitor's request.
      for (const header of [
        "cookie",
        "authorization",
        "referer",
        "origin",
        "x-forwarded-for",
        "x-real-ip",
      ]) {
        expect(envelope.headers, header).not.toHaveProperty(header);
      }

      // Every request the page made stayed on this site's origin.
      const origin = new URL(page.url()).origin;
      for (const url of requestedUrls) {
        expect(new URL(url).origin, url).toBe(origin);
      }
    });

    // A thrown value that isn't an Error has no stack, so Sentry's own
    // handlers name its frame after the page's full address, query and
    // fragment included.
    test("a value an inline script throws after the SDK loaded carries none of the page's address", async ({
      page,
    }) => {
      const pageToken = ["SECRET", "TOKEN", "VALUE"].join("");
      await page.goto(
        `/?email=jane@example.com&token=${pageToken}#access_token=abc.def.ghi`,
      );
      await waitForHydration(page);

      // The first error loads the SDK, whose handlers take over.
      const sdkReport = nextTunnelResponse(page);
      await throwInPage(page, "Test error that loads the SDK");
      await sdkReport;

      const tunnelResponse = nextTunnelResponse(page);
      await page.evaluate((marker) => {
        const script = document.createElement("script");
        // The page's own nonce, which the Content Security Policy requires.
        script.nonce =
          document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce ??
          "";
        script.textContent = `throw ${JSON.stringify(marker)};`;
        document.body.append(script);
      }, "Test thrown string");
      expect((await tunnelResponse).status()).toBe(200);

      const { envelope, event } = await waitForEvent("Test thrown string");
      expect(event).toMatchObject({
        release: MONITORING_TEST_RELEASE,
        exception: {
          values: [
            {
              stacktrace: {
                frames: [
                  {
                    filename: expect.stringContaining(
                      "?email=[Filtered]&token=[Filtered]#access_token=[Filtered]",
                    ),
                  },
                ],
              },
            },
          ],
        },
      });
      expect(envelope.raw).not.toContain(pageToken);
      expectNothingPersonal(envelope);
    });

    test("a server error reaches Sentry tagged and scrubbed, and the visitor sees no details", async ({
      request,
    }) => {
      const response = await request.get(
        "/api/e2e/server-error?email=jane@example.com",
        {
          headers: {
            cookie: "session=abc123",
            authorization: "Bearer abc.def.ghi",
          },
        },
      );
      expect(response.status()).toBe(500);
      const body = await response.text();
      expect(body).not.toContain("Test server error");
      expect(body).not.toContain("jane");
      expect(body).not.toMatch(/\bat \S+ \(/);

      const { envelope, event } = await waitForEvent("Test server error");
      expect(envelope.path).toBe(`/api/${MONITORING_PROJECT_ID}/envelope/`);
      expect(envelope.sentryKey).toBe(MONITORING_PUBLIC_KEY);
      expect(event).toMatchObject({
        release: MONITORING_TEST_RELEASE,
        environment: "preview",
        platform: "node",
        exception: {
          values: [
            {
              type: "Error",
              value: "Test server error for [email]",
              mechanism: {
                type: "auto.function.nextjs.on_request_error",
                handled: false,
              },
            },
          ],
        },
      });
      expect(event).not.toHaveProperty("user");
      expect(event).not.toHaveProperty("request.cookies");
      expect(event).not.toHaveProperty("request.headers.cookie");
      expect(event).not.toHaveProperty("request.headers.authorization");
      expectNothingPersonal(envelope);
    });

    test("the tunnel forwards only this site's project, with the security headers", async ({
      request,
    }) => {
      const envelope = `${JSON.stringify({
        dsn: `https://${MONITORING_PUBLIC_KEY}@attacker.example/1`,
      })}\n{"type":"event"}\n{}`;
      const response = await request.post("/api/monitoring", {
        data: envelope,
        headers: { "content-type": "text/plain;charset=UTF-8" },
      });

      expect(response.status()).toBe(403);
      expect(await response.json()).toMatchObject({
        error: {
          code: "dsn_not_allowed",
          request_id: expect.stringMatching(/^req_/),
        },
      });
      expect(response.headers()["x-content-type-options"]).toBe("nosniff");
      expect(response.headers()["strict-transport-security"]).toBeDefined();
    });
  });

  // Also runs against deployments: on Vercel, where the build uploads source
  // maps to Sentry and then deletes them, this is the check that they are
  // really gone.
  test("no source map is reachable, and no script points at one", async ({
    page,
    request,
  }) => {
    const scripts = new Set<string>();
    page.on("response", (response) => {
      if (response.request().resourceType() === "script") {
        scripts.add(response.url());
      }
    });
    await page.goto("/");
    await waitForHydration(page);
    if (!testsDeployment) {
      // An error loads the SDK's own files too. Not against a deployment,
      // where it would report a test error to the real project.
      const tunnelResponse = nextTunnelResponse(page);
      await throwInPage(page, "Test error that loads the SDK");
      await tunnelResponse;
    }

    expect(scripts.size).toBeGreaterThan(3);
    for (const url of scripts) {
      const source = await (await request.get(url)).text();
      for (const [, reference = ""] of source.matchAll(
        /[#@] sourceMappingURL=(\S+)/g,
      )) {
        expect(reference, `inline source map in ${url}`).not.toMatch(/^data:/);
        const map = await request.get(new URL(reference, url).href);
        expect(map.status(), `source map of ${url}`).toBe(404);
      }
      expect((await request.get(`${url}.map`)).status(), `${url}.map`).toBe(
        404,
      );
    }
  });
});
