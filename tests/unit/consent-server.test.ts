import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CONSENT_COOKIE,
  CONSENT_GRANTED,
  CONSENT_MAX_AGE_SECONDS,
  NECESSARY_ONLY,
  type ConsentActionState,
} from "@/lib/consent";
import { THEME_COOKIE, THEME_MAX_AGE_SECONDS } from "@/lib/theme";

// The consent and theme server actions and the server-side consent reader
// (P0-14, D-032). Next.js's request cookies and headers are replaced by a
// small in-memory store, so these tests see exactly what the actions set.

interface SetCall {
  readonly name: string;
  readonly value: string;
  readonly options: Readonly<Record<string, unknown>>;
}

const request = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  headers: new Map<string, string>(),
  set: [] as SetCall[],
  deleted: [] as Readonly<Record<string, unknown>>[],
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = request.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (
      name: string,
      value: string,
      options: Readonly<Record<string, unknown>>,
    ) => {
      request.set.push({ name, value, options });
    },
    delete: (options: Readonly<Record<string, unknown>>) => {
      request.deleted.push(options);
    },
  }),
  headers: async () => ({
    get: (name: string) => request.headers.get(name.toLowerCase()) ?? null,
  }),
}));

const NOW = new Date("2026-12-05T12:00:00Z");
const NOW_SECONDS = NOW.getTime() / 1000;
const PREVIOUS: ConsentActionState = {
  consent: { choices: NECESSARY_ONLY, source: "default" },
  error: false,
};

function form(entries: readonly (readonly [string, string])[]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  request.cookies.clear();
  request.headers.clear();
  request.set.length = 0;
  request.deleted.length = 0;
});

describe("readConsent", () => {
  it("is the default, everything optional off, without a cookie", async () => {
    const { readConsent, hasConsent } = await import("@/server/consent");
    expect(await readConsent()).toEqual({
      choices: NECESSARY_ONLY,
      source: "default",
    });
    expect(await hasConsent("analytics")).toBe(false);
  });

  it("reads a saved choice", async () => {
    request.cookies.set(CONSENT_COOKIE, `v1.analytics.${NOW_SECONDS}`);
    const { readConsent, hasConsent } = await import("@/server/consent");
    expect(await readConsent()).toEqual({
      choices: { analytics: true },
      source: "saved",
    });
    expect(await hasConsent("analytics")).toBe(true);
  });

  it("reads Sec-GPC: 1 as a refusal", async () => {
    request.headers.set("sec-gpc", "1");
    const { readConsent, hasConsent } = await import("@/server/consent");
    expect(await readConsent()).toEqual({
      choices: NECESSARY_ONLY,
      source: "gpc",
    });
    expect(await hasConsent("analytics")).toBe(false);
  });

  it.each([
    ["an older version", `v0.analytics.${NOW_SECONDS}`],
    ["an edited category", `v1.analytics-ads.${NOW_SECONDS}`],
    [
      "an expired choice",
      `v1.analytics.${NOW_SECONDS - CONSENT_MAX_AGE_SECONDS}`,
    ],
    ["a forged value", "analytics=true"],
  ])("ignores %s and asks again", async (_case, value) => {
    request.cookies.set(CONSENT_COOKIE, value);
    const { readConsent, hasConsent } = await import("@/server/consent");
    expect(await readConsent()).toEqual({
      choices: NECESSARY_ONLY,
      source: "default",
    });
    expect(await hasConsent("analytics")).toBe(false);
  });
});

describe("saveConsent", () => {
  it("saves an accept in a first-party, server-only, Lax and Secure cookie", async () => {
    const { saveConsent } = await import("@/server/consent/actions");
    const result = await saveConsent(
      PREVIOUS,
      form([["analytics", CONSENT_GRANTED]]),
    );

    expect(result).toEqual<ConsentActionState>({
      consent: { choices: { analytics: true }, source: "saved" },
      error: false,
    });
    expect(request.set).toEqual<SetCall[]>([
      {
        name: CONSENT_COOKIE,
        value: `v1.analytics.${NOW_SECONDS}`,
        options: {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          path: "/",
          maxAge: CONSENT_MAX_AGE_SECONDS,
        },
      },
    ]);
  });

  it("saves a reject as none", async () => {
    const { saveConsent } = await import("@/server/consent/actions");
    const result = await saveConsent(PREVIOUS, form([["analytics", "denied"]]));
    expect(result.consent).toEqual({
      choices: NECESSARY_ONLY,
      source: "saved",
    });
    expect(request.set.map((call) => call.value)).toEqual([
      `v1.none.${NOW_SECONDS}`,
    ]);
  });

  it("saves a reject over a Global Privacy Control signal", async () => {
    request.headers.set("sec-gpc", "1");
    const { saveConsent } = await import("@/server/consent/actions");
    const result = await saveConsent(PREVIOUS, form([]));
    expect(result.consent.source).toBe("saved");
    expect(request.set.map((call) => call.value)).toEqual([
      `v1.none.${NOW_SECONDS}`,
    ]);
  });

  it.each([
    ["an unknown value", [["analytics", "yes"]]],
    [
      "a repeated field",
      [
        ["analytics", CONSENT_GRANTED],
        ["analytics", CONSENT_GRANTED],
      ],
    ],
  ] as const)(
    "refuses %s, sets nothing and keeps the choice in effect",
    async (_case, entries) => {
      request.cookies.set(CONSENT_COOKIE, `v1.none.${NOW_SECONDS}`);
      const { saveConsent } = await import("@/server/consent/actions");
      const result = await saveConsent(PREVIOUS, form(entries));
      expect(result).toEqual<ConsentActionState>({
        consent: { choices: NECESSARY_ONLY, source: "saved" },
        error: true,
      });
      expect(request.set).toEqual([]);
    },
  );

  it("refuses input that isn't a form", async () => {
    const { saveConsent } = await import("@/server/consent/actions");
    // A server action can be called with any serializable arguments.
    const notAForm: unknown = { analytics: CONSENT_GRANTED };
    const result = await saveConsent(PREVIOUS, notAForm as FormData);
    expect(result.error).toBe(true);
    expect(result.consent.choices).toEqual(NECESSARY_ONLY);
    expect(request.set).toEqual([]);
  });

  it("ignores the previous state the browser sends", async () => {
    const { saveConsent } = await import("@/server/consent/actions");
    const forged: ConsentActionState = {
      consent: { choices: { analytics: true }, source: "saved" },
      error: false,
    };
    const result = await saveConsent(forged, form([["analytics", "denied"]]));
    expect(result.consent.choices).toEqual(NECESSARY_ONLY);
  });
});

describe("saveTheme", () => {
  it.each(["light", "dark"] as const)(
    "saves %s in a first-party, server-only cookie",
    async (choice) => {
      const { saveTheme } = await import("@/server/theme/actions");
      expect(await saveTheme(form([["theme", choice]]))).toEqual({ ok: true });
      expect(request.set).toEqual<SetCall[]>([
        {
          name: THEME_COOKIE,
          value: choice,
          options: {
            httpOnly: true,
            secure: true,
            sameSite: "lax",
            path: "/",
            maxAge: THEME_MAX_AGE_SECONDS,
          },
        },
      ]);
      expect(request.deleted).toEqual([]);
    },
  );

  it("deletes the cookie, with the path it was set with, for the system choice", async () => {
    const { saveTheme } = await import("@/server/theme/actions");
    expect(await saveTheme(form([["theme", "system"]]))).toEqual({ ok: true });
    expect(request.set).toEqual([]);
    expect(request.deleted).toEqual([
      expect.objectContaining({ name: THEME_COOKIE, path: "/" }),
    ]);
  });

  it.each([
    ["an unknown theme", [["theme", "blue"]]],
    ["no theme", []],
    [
      "two themes",
      [
        ["theme", "light"],
        ["theme", "dark"],
      ],
    ],
  ] as const)("refuses %s and changes nothing", async (_case, entries) => {
    const { saveTheme } = await import("@/server/theme/actions");
    expect(await saveTheme(form(entries))).toEqual({ ok: false });
    expect(request.set).toEqual([]);
    expect(request.deleted).toEqual([]);
  });

  it("refuses input that isn't a form", async () => {
    const { saveTheme } = await import("@/server/theme/actions");
    const notAForm: unknown = "dark";
    expect(await saveTheme(notAForm as FormData)).toEqual({ ok: false });
    expect(request.set).toEqual([]);
  });
});
