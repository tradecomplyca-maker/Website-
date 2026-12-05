import "server-only";

import type { DeviceType } from "./catalog";

// What analytics reads from a visitor's user agent (P10-07, D-034): whether
// it is a bot, and a coarse device class. The user agent itself is never
// sent: PostHog sees only our server's requests, so its own bot filtering,
// which reads the user agent, has nothing to work with. These checks run
// here instead.

/**
 * Bots, crawlers, previewers, monitors and scripted HTTP clients. Words
 * that only automated clients put in a user agent, kept short on purpose:
 * one word such as "bot" covers Googlebot, bingbot, GPTBot, ClaudeBot,
 * AhrefsBot, Applebot, DuckDuckBot and most others. "bot" must end a word
 * and not follow "cu", so a Cubot phone isn't taken for a bot.
 */
const BOT_PATTERN = new RegExp(
  [
    "(?<!cu)bot(?![a-z])",
    "crawl",
    "spider",
    "slurp",
    "scrap",
    "headless",
    "lighthouse",
    "pagespeed",
    "\\bptst\\b",
    "facebookexternalhit",
    "embedly",
    "mediapartners",
    "feedfetcher",
    "google-inspectiontool",
    "preview",
    "monitor",
    "uptime",
    "pingdom",
    "statuscake",
    "^curl/",
    "^wget",
    "^python",
    "^go-http-client",
    "^java/",
    "^okhttp",
    "^axios",
    "^node",
    "^undici",
    "^libwww",
    "httpclient",
  ].join("|"),
  "i",
);

/**
 * Whether a request's user agent belongs to a bot, crawler or script. A
 * missing or empty user agent counts as one: every browser sends it.
 */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  const value = userAgent?.trim() ?? "";
  return value === "" || BOT_PATTERN.test(value);
}

/**
 * The device class for `device_type`. Tablets first, because their user
 * agents also mention Android or Mobile. An iPad that asks for desktop
 * sites (the default since iPadOS 13) reads as desktop, which is what it
 * shows. `Sec-CH-UA-Mobile: ?1` marks a phone in Chromium browsers.
 */
export function deviceTypeOf(
  userAgent: string | null | undefined,
  mobileHint: string | null | undefined,
): DeviceType {
  const value = userAgent ?? "";
  if (/ipad|tablet|playbook|silk|kindle/i.test(value)) return "tablet";
  if (/android/i.test(value) && !/mobile/i.test(value)) return "tablet";
  if (mobileHint?.trim() === "?1") return "phone";
  if (/mobi|iphone|ipod|android|windows phone/i.test(value)) return "phone";
  return "desktop";
}
