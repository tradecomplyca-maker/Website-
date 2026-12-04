import { afterEach, describe, expect, it, vi } from "vitest";

import { localeDirection } from "@/i18n/direction";
import {
  DEFAULT_LOCALE,
  type LocaleBuildEnv,
  PUBLIC_LOCALES,
  routedLocales,
  servesPseudoLocale,
} from "@/i18n/locales";
import { messagesFor } from "@/i18n/messages";
import en from "@/i18n/messages/en.json";
import { buildRouting, routing } from "@/i18n/routing";
import {
  type Messages,
  PSEUDO_LOCALE,
  pseudoLocalize,
  pseudoLocalizeMessages,
} from "@/lib/pseudo-locale";

// Translations (P0-13, D-031).

describe("servesPseudoLocale", () => {
  it.each<[LocaleBuildEnv, string]>([
    [{ VERCEL_ENV: "preview", NODE_ENV: "production" }, "a Vercel preview"],
    [
      { VERCEL_ENV: "development", NODE_ENV: "production" },
      "a Vercel development build",
    ],
    [
      { VERCEL_ENV: " preview ", NODE_ENV: "production" },
      "a preview with stray spaces",
    ],
    [{ NODE_ENV: "development" }, "next dev"],
  ])("serves en-XA in %o (%s)", (env) => {
    expect(servesPseudoLocale(env)).toBe(true);
  });

  it.each<[LocaleBuildEnv, string]>([
    [
      { VERCEL_ENV: "production", NODE_ENV: "production" },
      "a production deployment",
    ],
    [
      { VERCEL_ENV: "production", NODE_ENV: "development" },
      "next dev with production's settings",
    ],
    [{ NODE_ENV: "production" }, "a build outside Vercel"],
    [{ VERCEL_ENV: "", NODE_ENV: "production" }, "an empty VERCEL_ENV"],
    [
      { VERCEL_ENV: "Preview", NODE_ENV: "production" },
      "a value Vercel doesn't set",
    ],
    [
      { VERCEL_ENV: "staging", NODE_ENV: "development" },
      "an unknown environment",
    ],
    [{}, "no environment at all"],
  ])("never serves en-XA in %o (%s)", (env) => {
    expect(servesPseudoLocale(env)).toBe(false);
  });
});

describe("locale lists", () => {
  it("keeps the pseudo-locale out of the public list that the picker, sitemap and hreflang read", () => {
    expect(PUBLIC_LOCALES).toEqual(["en"]);
    expect(PUBLIC_LOCALES).not.toContain(PSEUDO_LOCALE);
    expect(DEFAULT_LOCALE).toBe("en");
  });

  it("routes only the public locales in a production build", () => {
    const production = servesPseudoLocale({
      VERCEL_ENV: "production",
      NODE_ENV: "production",
    });

    expect(routedLocales(production)).toEqual(["en"]);
    expect(buildRouting(production).locales).toEqual(["en"]);
  });

  it("adds en-XA after the public locales in a preview build", () => {
    const preview = servesPseudoLocale({
      VERCEL_ENV: "preview",
      NODE_ENV: "production",
    });

    expect(routedLocales(preview)).toEqual(["en", "en-XA"]);
    expect(buildRouting(preview).locales).toEqual(["en", "en-XA"]);
  });

  it("routes by address only, English unprefixed, with no cookie or Link header", () => {
    expect(buildRouting(true)).toMatchObject({
      defaultLocale: "en",
      localePrefix: "as-needed",
      localeDetection: false,
      localeCookie: false,
      alternateLinks: false,
    });
  });

  describe("this build's routing", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    it("leaves en-XA out unless next.config.ts wrote the flag in", () => {
      expect(routing.locales).toEqual(["en"]);
    });

    it.each(["", "0", "true", "on"])(
      "leaves en-XA out when the flag is %j",
      async (value) => {
        vi.stubEnv("I18N_PSEUDO_LOCALE", value);
        vi.resetModules();
        const { routing: built } = await import("@/i18n/routing");

        expect(built.locales).toEqual(["en"]);
      },
    );

    it("routes en-XA when the flag is 1", async () => {
      vi.stubEnv("I18N_PSEUDO_LOCALE", "1");
      vi.resetModules();
      const { routing: built } = await import("@/i18n/routing");

      expect(built.locales).toEqual(["en", "en-XA"]);
    });
  });
});

describe("messagesFor", () => {
  it("gives English the source messages", () => {
    expect(messagesFor("en")).toBe(en);
  });

  it("makes the pseudo-locale's messages from en.json, every key kept", () => {
    const pseudo = messagesFor(PSEUDO_LOCALE);

    expect(pseudo).toEqual(pseudoLocalizeMessages(en));
    expect(pseudo.HomePage.title).toBe(pseudoLocalize(en.HomePage.title));
    expect(pseudo.Metadata.description).toBe(
      pseudoLocalize(en.Metadata.description),
    );
    expect(messagesFor(PSEUDO_LOCALE)).toBe(pseudo);
  });

  it("holds only valid ICU messages, each pseudo-localized into a longer one", () => {
    const check = (messages: Messages, path: string) => {
      for (const [key, value] of Object.entries(messages)) {
        if (typeof value === "string") {
          expect(value, `${path}${key}`).toMatch(/\S/);
          expect(pseudoLocalize(value).length).toBeGreaterThan(value.length);
        } else {
          check(value, `${path}${key}.`);
        }
      }
    };
    check(en, "");
  });
});

describe("navigation helpers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("keep English addresses unprefixed and prefix the pseudo-locale's", async () => {
    vi.stubEnv("I18N_PSEUDO_LOCALE", "1");
    vi.resetModules();
    const { getPathname } = await import("@/i18n/navigation");

    expect(getPathname({ href: "/sell", locale: "en" })).toBe("/sell");
    expect(getPathname({ href: "/", locale: "en" })).toBe("/");
    expect(getPathname({ href: "/sell", locale: "en-XA" })).toBe("/en-XA/sell");
  });
});

describe("localeDirection", () => {
  it.each(["en", "en-XA", "en-US", "de", "ja", "zh-Hant", "ku", "az-Latn"])(
    "is ltr for %s",
    (locale) => {
      expect(localeDirection(locale)).toBe("ltr");
    },
  );

  it.each([
    "ar",
    "ar-EG",
    "he",
    "fa",
    "ur",
    "ps",
    "ckb",
    "dv",
    "yi",
    "az-Arab",
    "pa-Arab",
  ])("is rtl for %s", (locale) => {
    expect(localeDirection(locale)).toBe("rtl");
  });

  it.each(["", "not a locale", "en_US"])(
    "falls back to ltr for the invalid tag %j",
    (locale) => {
      expect(localeDirection(locale)).toBe("ltr");
    },
  );
});
