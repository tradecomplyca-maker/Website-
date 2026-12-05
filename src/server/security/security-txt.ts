// /.well-known/security.txt (RFC 9116; P0-10, D-023): tells security
// researchers how to report a vulnerability, and links the vulnerability
// disclosure policy page (P11-07, D-037).

// RFC 9116 allows mailto:, https: and tel: contact URIs; a web URI must be
// https.
const CONTACT_PROTOCOLS = new Set(["mailto:", "https:", "tel:"]);

// The RFC recommends an Expires date less than a year ahead. The file is
// rebuilt from the current settings on every request, so a short window
// costs nothing and limits how long a copy that someone saved keeps an old
// contact looking current.
const EXPIRES_AFTER_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const SECURITY_TXT_PATH = "/.well-known/security.txt";

/** The disclosure policy page's address in the default locale (no prefix). */
export const DISCLOSURE_POLICY_PATH = "/security/disclosure";

export interface SecurityTxtConfig {
  contacts: URL[];
  canonical: URL;
  policy: URL;
}

export interface SecurityTxtEnv {
  /** SECURITY_TXT_CONTACT: one or more contact URIs, comma-separated. */
  contact: string | undefined;
  /** NEXT_PUBLIC_SITE_URL: the site's https origin. */
  siteUrl: string | undefined;
}

function parseContact(value: string): URL {
  const url = URL.canParse(value) ? new URL(value) : null;
  const isValid =
    url !== null &&
    !/\s/.test(value) &&
    CONTACT_PROTOCOLS.has(url.protocol) &&
    (url.protocol !== "mailto:" || /^[^@\s]+@[^@\s]+$/.test(url.pathname));
  if (!isValid) {
    throw new Error(
      "SECURITY_TXT_CONTACT must be a comma-separated list of mailto:, https: or tel: URIs.",
    );
  }
  return url;
}

function parseSiteUrl(value: string): URL {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url === null || url.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an https URL.");
  }
  return url;
}

/**
 * Reads SECURITY_TXT_CONTACT: null while it is unset, the contact URIs
 * otherwise. Throws on an invalid entry. The disclosure policy page lists
 * the same contacts.
 */
export function readSecurityContacts(
  contact: string | undefined,
): URL[] | null {
  const value = contact?.trim();
  if (!value) {
    return null;
  }
  return value.split(",").map((entry) => parseContact(entry.trim()));
}

/**
 * What a reader sees for a contact: the address of a mailto: URI, the
 * number of a tel: URI, the whole URL otherwise.
 */
export function contactLabel(contact: URL): string {
  return contact.protocol === "mailto:" || contact.protocol === "tel:"
    ? decodeURIComponent(contact.pathname)
    : contact.href;
}

/**
 * Reads the settings the file needs. Returns null while either is unset: the
 * contact address and the domain are owner decisions (P0-01, P0-02), and no
 * file is better than one with a made-up address. A value that is set but
 * invalid throws, so a misconfiguration shows up as an error, not a 404.
 */
export function readSecurityTxtConfig({
  contact,
  siteUrl,
}: SecurityTxtEnv): SecurityTxtConfig | null {
  const contacts = readSecurityContacts(contact);
  const siteUrlValue = siteUrl?.trim();
  if (contacts === null || !siteUrlValue) {
    return null;
  }

  // The file and the policy page live at the origin's root, whatever path
  // the site URL has.
  const site = parseSiteUrl(siteUrlValue);
  return {
    contacts,
    canonical: new URL(SECURITY_TXT_PATH, site),
    policy: new URL(DISCLOSURE_POLICY_PATH, site),
  };
}

/**
 * Expires is counted from the start of the current UTC day, so the file is
 * the same all day and caches cleanly. RFC 3339 without fractional seconds.
 */
export function securityTxtExpiry(now: Date): Date {
  const startOfDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return new Date(startOfDay + EXPIRES_AFTER_DAYS * DAY_MS);
}

function formatDateTime(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function buildSecurityTxt(config: SecurityTxtConfig, now: Date): string {
  const fields: [string, string][] = [
    ...config.contacts.map((contact): [string, string] => [
      "Contact",
      contact.href,
    ]),
    ["Expires", formatDateTime(securityTxtExpiry(now))],
    ["Preferred-Languages", "en"],
    ["Canonical", config.canonical.href],
    ["Policy", config.policy.href],
  ];
  return fields.map(([name, value]) => `${name}: ${value}\n`).join("");
}
