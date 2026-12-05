import { describe, expect, it } from "vitest";

import { ALLOWED_POSTHOG_HOSTS } from "@/server/analytics";
import { appVersion, readAnalyticsConfig } from "@/server/analytics/config";
import { newEventId } from "@/server/analytics/event-id";
import { deviceTypeOf, isBotUserAgent } from "@/server/analytics/visitor";

// Analytics settings, event ids and what is read from a visitor's user
// agent (P10-07, D-034).

const KEY = "phc_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefg";

describe("readAnalyticsConfig", () => {
  it("is off when neither variable is set", () => {
    expect(readAnalyticsConfig({})).toEqual({ status: "off" });
    expect(
      readAnalyticsConfig({ POSTHOG_PROJECT_KEY: " ", POSTHOG_HOST: "" }),
    ).toEqual({ status: "off" });
  });

  it.each(ALLOWED_POSTHOG_HOSTS)("is on with %s", (host) => {
    expect(
      readAnalyticsConfig({ POSTHOG_PROJECT_KEY: KEY, POSTHOG_HOST: host }),
    ).toEqual({
      status: "on",
      config: { projectKey: KEY, captureUrl: `${host}/i/v1/analytics/events` },
    });
  });

  it("allows only PostHog Cloud's US and EU hosts", () => {
    expect(ALLOWED_POSTHOG_HOSTS).toEqual([
      "https://us.i.posthog.com",
      "https://eu.i.posthog.com",
    ]);
  });

  it.each([
    "",
    "http://us.i.posthog.com",
    "https://us.i.posthog.com/",
    "https://us.i.posthog.com/i/v1/analytics/events",
    "https://US.i.posthog.com",
    "https://us.posthog.com",
    "https://app.posthog.com",
    "https://us.i.posthog.com.example.com",
    "https://us.i.posthog.com@example.com",
    "https://eu.i.posthog.com:8443",
    "https://posthog.example.com",
    "us.i.posthog.com",
  ])("refuses the host %j", (host) => {
    expect(
      readAnalyticsConfig({ POSTHOG_PROJECT_KEY: KEY, POSTHOG_HOST: host }),
    ).toEqual({ status: "invalid", setting: "POSTHOG_HOST" });
  });

  it.each([
    ["missing", ""],
    ["a personal API key", "phx_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"],
    ["too short", "phc_abc"],
    ["with a space", "phc_AbCdEfGhIjKl MnOpQrSt"],
    ["with a header break", "phc_AbCdEfGhIjKlMnOpQrSt\r\nX-Evil: 1"],
  ])("refuses a project key that is %s", (_, key) => {
    expect(
      readAnalyticsConfig({
        POSTHOG_PROJECT_KEY: key,
        POSTHOG_HOST: "https://us.i.posthog.com",
      }),
    ).toEqual({ status: "invalid", setting: "POSTHOG_PROJECT_KEY" });
  });
});

describe("appVersion", () => {
  it("is the commit's short hash", () => {
    expect(appVersion("a1b2c3d4e5f60718293a4b5c6d7e8f9012345678")).toBe(
      "a1b2c3d",
    );
  });

  it("is unknown without a valid release", () => {
    expect(appVersion(undefined)).toBe("unknown");
    expect(appVersion("")).toBe("unknown");
    expect(appVersion("not-a-sha")).toBe("unknown");
  });
});

describe("newEventId", () => {
  const UUID_V7 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("is a lowercase UUIDv7 that starts with the time", () => {
    const now = Date.UTC(2026, 11, 5, 12, 0, 0, 123);
    const id = newEventId(now);
    expect(id).toMatch(UUID_V7);
    expect(Number.parseInt(id.replace(/-/g, "").slice(0, 12), 16)).toBe(now);
  });

  it("is different every time", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newEventId()));
    expect(ids.size).toBe(1000);
  });
});

describe("isBotUserAgent", () => {
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0 Safari/537.36",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    "AdsBot-Google (+http://www.google.com/adsbot.html)",
    "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
    "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)",
    "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse",
    "Better Stack Better Uptime Bot Mozilla/5.0",
    "Mozilla/5.0 (compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Scrapy/2.11 (+https://scrapy.org)",
    "curl/8.5.0",
    "Wget/1.21.4",
    "python-requests/2.32.3",
    "Go-http-client/2.0",
    "node",
    "axios/1.7.7",
    "",
    "   ",
    null,
    undefined,
  ])("skips %j", (userAgent) => {
    expect(isBotUserAgent(userAgent)).toBe(true);
  });

  it.each([
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  ])("keeps %j", (userAgent) => {
    expect(isBotUserAgent(userAgent)).toBe(false);
  });
});

describe("deviceTypeOf", () => {
  it.each([
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      null,
      "desktop",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      null,
      "phone",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "?1",
      "phone",
    ],
    [
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "?1",
      "phone",
    ],
    [
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      null,
      "tablet",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "?0",
      "tablet",
    ],
    ["", null, "desktop"],
  ] as const)("reads %j with hint %j as %s", (userAgent, hint, expected) => {
    expect(deviceTypeOf(userAgent, hint)).toBe(expected);
  });
});
