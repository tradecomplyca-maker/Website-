import { describe, expect, it } from "vitest";

import {
  CONSENT_DENIED,
  CONSENT_GRANTED,
  CONSENT_MAX_AGE_SECONDS,
  CONSENT_VERSION,
  effectiveConsent,
  isGlobalPrivacyControlOn,
  NECESSARY_ONLY,
  needsConsentPrompt,
  parseConsentCookie,
  parseConsentForm,
  serializeConsent,
  type StoredConsent,
} from "@/lib/consent";

// Cookie consent (P0-14, D-032): the cookie format, the form the banner and
// the settings dialog send, and the choices in effect for a request.

const NOW = new Date("2026-12-05T12:00:00Z");
const NOW_SECONDS = NOW.getTime() / 1000;
const ANALYTICS_ON = { analytics: true } as const;

function form(entries: readonly (readonly [string, string])[]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe("serializeConsent", () => {
  it("writes the version, the allowed categories and the time in Unix seconds", () => {
    expect(serializeConsent(ANALYTICS_ON, NOW)).toBe(
      `v${CONSENT_VERSION}.analytics.${NOW_SECONDS}`,
    );
  });

  it("writes none when nothing optional is allowed", () => {
    expect(serializeConsent(NECESSARY_ONLY, NOW)).toBe(
      `v1.none.${NOW_SECONDS}`,
    );
  });

  it("drops milliseconds", () => {
    expect(
      serializeConsent(NECESSARY_ONLY, new Date(NOW.getTime() + 999)),
    ).toBe(`v1.none.${NOW_SECONDS}`);
  });

  it("uses only characters a cookie value takes without encoding", () => {
    expect(serializeConsent(ANALYTICS_ON, NOW)).toMatch(/^[a-z0-9.-]+$/);
  });
});

describe("parseConsentCookie", () => {
  it("reads back what serializeConsent wrote", () => {
    for (const choices of [ANALYTICS_ON, NECESSARY_ONLY]) {
      expect(
        parseConsentCookie(serializeConsent(choices, NOW), NOW),
      ).toEqual<StoredConsent>({ choices, decidedAt: NOW_SECONDS });
    }
  });

  it("returns null without a cookie", () => {
    expect(parseConsentCookie(undefined, NOW)).toBeNull();
  });

  it.each([
    ["an older version", `v0.analytics.${NOW_SECONDS}`],
    ["a newer version", `v2.analytics.${NOW_SECONDS}`],
    ["a version with a leading zero", `v01.analytics.${NOW_SECONDS}`],
    ["a timestamp with a leading zero", `v1.analytics.0${NOW_SECONDS}`],
    ["no version", `analytics.${NOW_SECONDS}`],
    ["an unknown category", `v1.marketing.${NOW_SECONDS}`],
    ["a known and an unknown category", `v1.analytics-ads.${NOW_SECONDS}`],
    ["a repeated category", `v1.analytics-analytics.${NOW_SECONDS}`],
    ["none with a category", `v1.none-analytics.${NOW_SECONDS}`],
    ["an empty category", `v1.analytics-.${NOW_SECONDS}`],
    ["an empty list", `v1..${NOW_SECONDS}`],
    ["capital letters", `v1.Analytics.${NOW_SECONDS}`],
    ["an extra part", `v1.analytics.${NOW_SECONDS}.1`],
    ["no timestamp", "v1.analytics"],
    ["a negative timestamp", "v1.analytics.-1"],
    ["a timestamp with letters", "v1.analytics.17648928OO"],
    ["spaces", ` v1.analytics.${NOW_SECONDS}`],
    ["an encoded value", `v1%2Eanalytics%2E${NOW_SECONDS}`],
    ["JSON", JSON.stringify({ analytics: true })],
    ["true", "true"],
    ["an empty string", ""],
    ["a very long value", `v1.${"a".repeat(5000)}.${NOW_SECONDS}`],
  ])("refuses %s", (_case, value) => {
    expect(parseConsentCookie(value, NOW)).toBeNull();
  });

  it("refuses a choice older than its lifetime", () => {
    const expired = NOW_SECONDS - CONSENT_MAX_AGE_SECONDS;
    expect(parseConsentCookie(`v1.analytics.${expired}`, NOW)).toBeNull();
    expect(
      parseConsentCookie(`v1.analytics.${expired + 1}`, NOW),
    ).not.toBeNull();
  });

  it("allows five minutes of clock skew and refuses a later time", () => {
    const skew = 5 * 60;
    expect(
      parseConsentCookie(`v1.analytics.${NOW_SECONDS + skew}`, NOW),
    ).not.toBeNull();
    expect(
      parseConsentCookie(`v1.analytics.${NOW_SECONDS + skew + 1}`, NOW),
    ).toBeNull();
  });

  it("never turns a category on for a cookie it refuses", () => {
    // A refused cookie reads as no choice, which has everything optional off.
    const refused = parseConsentCookie("v2.analytics.1", NOW);
    expect(effectiveConsent(refused, false).choices).toEqual(NECESSARY_ONLY);
  });
});

describe("parseConsentForm", () => {
  it("reads granted and denied", () => {
    expect(parseConsentForm(form([["analytics", CONSENT_GRANTED]]))).toEqual(
      ANALYTICS_ON,
    );
    expect(parseConsentForm(form([["analytics", CONSENT_DENIED]]))).toEqual(
      NECESSARY_ONLY,
    );
  });

  it("reads a missing field, an unticked checkbox, as denied", () => {
    expect(parseConsentForm(form([]))).toEqual(NECESSARY_ONLY);
  });

  it("ignores fields it doesn't know, which can't turn anything on", () => {
    expect(
      parseConsentForm(
        form([
          ["marketing", CONSENT_GRANTED],
          ["$ACTION_ID_abc", ""],
        ]),
      ),
    ).toEqual(NECESSARY_ONLY);
  });

  it.each([
    ["another value", [["analytics", "yes"]]],
    ["an empty value", [["analytics", ""]]],
    ["a capitalized value", [["analytics", "Granted"]]],
    ["a value with spaces", [["analytics", " granted"]]],
    [
      "the field twice",
      [
        ["analytics", CONSENT_GRANTED],
        ["analytics", CONSENT_GRANTED],
      ],
    ],
    [
      "granted and denied together",
      [
        ["analytics", CONSENT_DENIED],
        ["analytics", CONSENT_GRANTED],
      ],
    ],
  ] as const)("refuses %s", (_case, entries) => {
    expect(parseConsentForm(form(entries))).toBeNull();
  });

  it("refuses a file in place of a value", () => {
    const data = new FormData();
    data.append("analytics", new Blob([CONSENT_GRANTED]), "granted");
    expect(parseConsentForm(data)).toBeNull();
  });
});

describe("effectiveConsent", () => {
  const stored: StoredConsent = { choices: ANALYTICS_ON, decidedAt: 1 };

  it("honors a saved choice, with or without Global Privacy Control", () => {
    // The visitor made this choice on this site, after the signal.
    expect(effectiveConsent(stored, false)).toEqual({
      choices: ANALYTICS_ON,
      source: "saved",
    });
    expect(effectiveConsent(stored, true)).toEqual({
      choices: ANALYTICS_ON,
      source: "saved",
    });
  });

  it("reads Global Privacy Control without a saved choice as a refusal", () => {
    const state = effectiveConsent(null, true);
    expect(state).toEqual({ choices: NECESSARY_ONLY, source: "gpc" });
    expect(needsConsentPrompt(state)).toBe(false);
  });

  it("keeps everything optional off and asks before any choice", () => {
    const state = effectiveConsent(null, false);
    expect(state).toEqual({ choices: NECESSARY_ONLY, source: "default" });
    expect(needsConsentPrompt(state)).toBe(true);
  });

  it("doesn't ask once a choice is saved", () => {
    expect(needsConsentPrompt(effectiveConsent(stored, false))).toBe(false);
  });
});

describe("isGlobalPrivacyControlOn", () => {
  it("is on only for the value 1", () => {
    expect(isGlobalPrivacyControlOn("1")).toBe(true);
    expect(isGlobalPrivacyControlOn(" 1 ")).toBe(true);
  });

  it.each([null, "", "0", "true", "yes", "11", "1, 1"])(
    "is off for %o",
    (header) => {
      expect(isGlobalPrivacyControlOn(header)).toBe(false);
    },
  );
});
