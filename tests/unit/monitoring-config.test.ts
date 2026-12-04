import { describe, expect, it } from "vitest";

import {
  environmentFromVercelEnv,
  envelopeUrl,
  parseRelease,
  parseSentryDsn,
  readMonitoringConfig,
  releaseFromCommitEnv,
} from "@/lib/monitoring/config";

// A made-up key in Sentry's format (32 hex characters), never a real one.
const HEX_DIGITS = "0123456789abcdef";
const KEY = HEX_DIGITS.repeat(2);
const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

describe("parseSentryDsn", () => {
  it("splits an https DSN into its parts", () => {
    expect(
      parseSentryDsn(`https://${KEY}@o12.ingest.us.sentry.io/4501`),
    ).toEqual({
      dsn: `https://${KEY}@o12.ingest.us.sentry.io/4501`,
      protocol: "https:",
      host: "o12.ingest.us.sentry.io",
      path: "",
      projectId: "4501",
      publicKey: KEY,
    });
  });

  it("keeps a port and a path in front of the project id", () => {
    expect(
      parseSentryDsn(` https://${KEY}@sentry.example.com:9000/relay/7 `),
    ).toMatchObject({
      dsn: `https://${KEY}@sentry.example.com:9000/relay/7`,
      host: "sentry.example.com:9000",
      path: "/relay",
      projectId: "7",
    });
  });

  it("allows plain http only for a receiver on this machine", () => {
    expect(parseSentryDsn(`http://${KEY}@localhost:3102/1`)?.protocol).toBe(
      "http:",
    );
    expect(parseSentryDsn(`http://${KEY}@127.0.0.1:3102/1`)).not.toBeNull();
    expect(parseSentryDsn(`http://${KEY}@[::1]:3102/1`)).not.toBeNull();
    expect(parseSentryDsn(`http://${KEY}@sentry.example.com/1`)).toBeNull();
  });

  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["blank", "   "],
    ["not a URL", "sentry"],
    ["another protocol", `ftp://${KEY}@sentry.example.com/1`],
    ["no key", "https://sentry.example.com/1"],
    ["a short key", "https://abc123@sentry.example.com/1"],
    ["an upper-case key", `https://${KEY.toUpperCase()}@sentry.example.com/1`],
    ["the legacy secret key", `https://${KEY}:${KEY}@sentry.example.com/1`],
    ["no project id", `https://${KEY}@sentry.example.com/`],
    ["a trailing slash", `https://${KEY}@sentry.example.com/1/`],
    ["a non-numeric project id", `https://${KEY}@sentry.example.com/web`],
    ["project id zero", `https://${KEY}@sentry.example.com/0`],
    ["a query", `https://${KEY}@sentry.example.com/1?x=1`],
    ["a fragment", `https://${KEY}@sentry.example.com/1#x`],
    ["whitespace inside", `https://${KEY}@sentry.example.com/ 1`],
    ["an empty path segment", `https://${KEY}@sentry.example.com//1`],
  ])("rejects %s", (_label, value) => {
    expect(parseSentryDsn(value)).toBeNull();
  });
});

describe("envelopeUrl", () => {
  it("is the project's envelope endpoint, with the public key", () => {
    const dsn = parseSentryDsn(
      `https://${KEY}@sentry.example.com:9000/relay/7`,
    );
    if (dsn === null) throw new Error("test DSN is invalid");
    expect(envelopeUrl(dsn)).toBe(
      `https://sentry.example.com:9000/relay/api/7/envelope/?sentry_key=${KEY}&sentry_version=7`,
    );
  });
});

describe("environmentFromVercelEnv", () => {
  it.each(["production", "preview", "development"] as const)(
    "keeps %s",
    (name) => {
      expect(environmentFromVercelEnv(name)).toBe(name);
    },
  );

  it("treats a build outside Vercel as development", () => {
    expect(environmentFromVercelEnv(undefined)).toBe("development");
    expect(environmentFromVercelEnv("")).toBe("development");
  });

  it.each(["Production", "staging", "prod", "test"])(
    "turns monitoring off for %s",
    (name) => {
      expect(environmentFromVercelEnv(name)).toBeNull();
    },
  );
});

describe("releaseFromCommitEnv", () => {
  it("prefers Vercel's commit, then GitHub's, in lower case", () => {
    expect(
      releaseFromCommitEnv({
        vercelGitCommitSha: SHA,
        githubSha: "b".repeat(40),
      }),
    ).toBe(SHA);
    expect(
      releaseFromCommitEnv({
        vercelGitCommitSha: "",
        githubSha: SHA.toUpperCase(),
      }),
    ).toBe(SHA);
  });

  it("gives no release without a commit id", () => {
    expect(
      releaseFromCommitEnv({
        vercelGitCommitSha: undefined,
        githubSha: undefined,
      }),
    ).toBeUndefined();
    expect(
      releaseFromCommitEnv({
        vercelGitCommitSha: "main",
        githubSha: undefined,
      }),
    ).toBeUndefined();
    expect(
      releaseFromCommitEnv({
        vercelGitCommitSha: "abc12",
        githubSha: undefined,
      }),
    ).toBeUndefined();
    expect(
      releaseFromCommitEnv({
        vercelGitCommitSha: `${SHA}; rm -rf`,
        githubSha: undefined,
      }),
    ).toBeUndefined();
  });
});

describe("readMonitoringConfig", () => {
  const dsn = `https://${KEY}@o12.ingest.us.sentry.io/4501`;

  it("reads what the build wrote into the code", () => {
    expect(
      readMonitoringConfig({ dsn, environment: "preview", release: SHA }),
    ).toEqual({
      dsn: parseSentryDsn(dsn),
      environment: "preview",
      release: SHA,
    });
  });

  it("works without a release", () => {
    expect(
      readMonitoringConfig({ dsn, environment: "production", release: "" })
        ?.release,
    ).toBeUndefined();
    expect(
      readMonitoringConfig({
        dsn,
        environment: "production",
        release: "not-a-sha",
      })?.release,
    ).toBeUndefined();
  });

  it("is off without a valid DSN", () => {
    expect(
      readMonitoringConfig({
        dsn: undefined,
        environment: "production",
        release: SHA,
      }),
    ).toBeNull();
    expect(
      readMonitoringConfig({
        dsn: "https://example.com",
        environment: "production",
        release: SHA,
      }),
    ).toBeNull();
  });

  it("is off without a known environment", () => {
    expect(
      readMonitoringConfig({ dsn, environment: "", release: SHA }),
    ).toBeNull();
    expect(
      readMonitoringConfig({ dsn, environment: undefined, release: SHA }),
    ).toBeNull();
    expect(
      readMonitoringConfig({ dsn, environment: "staging", release: SHA }),
    ).toBeNull();
  });
});

describe("parseRelease", () => {
  it("accepts a commit id, trimmed", () => {
    expect(parseRelease(` ${SHA} `)).toBe(SHA);
  });

  it.each([undefined, "", "not-a-sha", "abc", `${SHA}\n; rm -rf /`])(
    "gives no release for %j",
    (value) => {
      expect(parseRelease(value)).toBeUndefined();
    },
  );
});
