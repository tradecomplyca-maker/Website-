import { describe, expect, it } from "vitest";

import {
  buildSecurityTxt,
  contactLabel,
  readSecurityContacts,
  readSecurityTxtConfig,
  securityTxtExpiry,
} from "@/server/security/security-txt";

const siteUrl = "https://ai-market.example";

describe("readSecurityTxtConfig", () => {
  it.each([
    { contact: undefined, siteUrl },
    { contact: "", siteUrl },
    { contact: "   ", siteUrl },
    { contact: "mailto:security@ai-market.example", siteUrl: undefined },
    { contact: "mailto:security@ai-market.example", siteUrl: "" },
  ])("returns null until the owner sets both values: %j", (env) => {
    expect(readSecurityTxtConfig(env)).toBeNull();
  });

  it("reads one or more contacts and puts Canonical at the origin's root", () => {
    const config = readSecurityTxtConfig({
      contact:
        "mailto:security@ai-market.example, https://ai-market.example/security",
      siteUrl: "https://ai-market.example/some/path",
    });

    expect(config?.contacts.map((url) => url.href)).toEqual([
      "mailto:security@ai-market.example",
      "https://ai-market.example/security",
    ]);
    expect(config?.canonical.href).toBe(
      "https://ai-market.example/.well-known/security.txt",
    );
    expect(config?.policy.href).toBe(
      "https://ai-market.example/security/disclosure",
    );
  });

  it("accepts a tel: contact", () => {
    const config = readSecurityTxtConfig({
      contact: "tel:+1-201-555-0123",
      siteUrl,
    });

    expect(config?.contacts[0]?.href).toBe("tel:+1-201-555-0123");
  });

  it.each([
    "security@ai-market.example",
    "http://ai-market.example/security",
    "mailto:",
    "mailto:not-an-address",
    "javascript:alert(1)",
    "mailto:security@ai-market.example,",
    "mailto:security@ai-market.example\nExpires: 2099-01-01T00:00:00Z",
  ])("throws on a contact that isn't a valid URI: %j", (contact) => {
    expect(() => readSecurityTxtConfig({ contact, siteUrl })).toThrow(
      "SECURITY_TXT_CONTACT",
    );
  });

  it.each(["ai-market.example", "http://ai-market.example", "not a url"])(
    "throws on a site URL that isn't https: %j",
    (badSiteUrl) => {
      expect(() =>
        readSecurityTxtConfig({
          contact: "mailto:security@ai-market.example",
          siteUrl: badSiteUrl,
        }),
      ).toThrow("NEXT_PUBLIC_SITE_URL");
    },
  );
});

describe("securityTxtExpiry", () => {
  it("is 30 days after the start of the current UTC day", () => {
    expect(
      securityTxtExpiry(new Date("2026-12-04T23:59:59.999Z")).toISOString(),
    ).toBe("2027-01-03T00:00:00.000Z");
    expect(
      securityTxtExpiry(new Date("2026-12-04T00:00:00.000Z")).toISOString(),
    ).toBe("2027-01-03T00:00:00.000Z");
  });

  it("is always in the future and less than a year ahead (RFC 9116)", () => {
    for (const now of [
      new Date("2026-12-04T00:00:00.000Z"),
      new Date("2026-12-04T23:59:59.999Z"),
      new Date("2028-02-29T12:00:00.000Z"),
    ]) {
      const ahead = securityTxtExpiry(now).getTime() - now.getTime();

      expect(ahead).toBeGreaterThan(0);
      expect(ahead).toBeLessThan(365 * 24 * 60 * 60 * 1000);
    }
  });
});

describe("buildSecurityTxt", () => {
  it("writes the RFC 9116 fields, one per line", () => {
    const config = readSecurityTxtConfig({
      contact:
        "mailto:security@ai-market.example,https://ai-market.example/security",
      siteUrl,
    });
    if (config === null) throw new Error("expected a config");

    expect(buildSecurityTxt(config, new Date("2026-12-04T10:30:00Z"))).toBe(
      [
        "Contact: mailto:security@ai-market.example",
        "Contact: https://ai-market.example/security",
        "Expires: 2027-01-03T00:00:00Z",
        "Preferred-Languages: en",
        "Canonical: https://ai-market.example/.well-known/security.txt",
        "Policy: https://ai-market.example/security/disclosure",
        "",
      ].join("\n"),
    );
  });
});

describe("readSecurityContacts", () => {
  it.each([undefined, "", "  "])("returns null while unset: %j", (value) => {
    expect(readSecurityContacts(value)).toBeNull();
  });

  it("reads the contacts without the site URL", () => {
    expect(
      readSecurityContacts("mailto:security@ai-market.example")?.map(
        (url) => url.href,
      ),
    ).toEqual(["mailto:security@ai-market.example"]);
  });

  it("throws on an invalid entry", () => {
    expect(() => readSecurityContacts("security@ai-market.example")).toThrow(
      /SECURITY_TXT_CONTACT/,
    );
  });
});

describe("contactLabel", () => {
  it.each([
    ["mailto:security@ai-market.example", "security@ai-market.example"],
    ["tel:+1-201-555-0123", "+1-201-555-0123"],
    [
      "https://ai-market.example/security",
      "https://ai-market.example/security",
    ],
  ])("shows %s as %s", (uri, label) => {
    expect(contactLabel(new URL(uri))).toBe(label);
  });
});
