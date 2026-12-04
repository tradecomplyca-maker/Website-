import type * as SentrySdk from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The SDK itself is replaced: these tests check what the server interface
// hands to it, and that it is never touched while monitoring is off.
const sdk = vi.hoisted(() => ({
  init: vi.fn<typeof SentrySdk.init>(),
  captureException: vi.fn<typeof SentrySdk.captureException>(),
  captureRequestError: vi.fn<typeof SentrySdk.captureRequestError>(),
}));
vi.mock("@sentry/nextjs", () => sdk);

const HEX_DIGITS = "0123456789abcdef";
const KEY = HEX_DIGITS.repeat(2);
const DSN = `https://${KEY}@o12.ingest.us.sentry.io/4501`;
const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

function turnMonitoringOn(): void {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
  vi.stubEnv("MONITORING_ENVIRONMENT", "preview");
  vi.stubEnv("MONITORING_RELEASE", SHA);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
  vi.stubEnv("MONITORING_ENVIRONMENT", "");
  vi.stubEnv("MONITORING_RELEASE", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const requestError = [
  new Error("boom"),
  { path: "/l/agent", method: "GET", headers: {} },
  {
    routerKind: "App Router",
    routePath: "/l/[slug]",
    routeType: "render",
    renderSource: "react-server-components",
    revalidateReason: undefined,
  },
] as const;

describe("server monitoring", () => {
  describe("when it is off", () => {
    it("never starts or calls the SDK", async () => {
      const monitoring = await import("@/server/monitoring");
      await monitoring.startMonitoring();
      await monitoring.reportError(new Error("boom"), { userId: "u1" });
      await monitoring.reportRequestError(...requestError);

      expect(monitoring.getMonitoringConfig()).toBeNull();
      expect(sdk.init).not.toHaveBeenCalled();
      expect(sdk.captureException).not.toHaveBeenCalled();
      expect(sdk.captureRequestError).not.toHaveBeenCalled();
    });

    it("stays off with a DSN but an environment the build didn't accept", async () => {
      vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
      const monitoring = await import("@/server/monitoring");
      await monitoring.startMonitoring();
      expect(sdk.init).not.toHaveBeenCalled();
    });
  });

  describe("when it is on", () => {
    beforeEach(turnMonitoringOn);

    it("starts the SDK with our DSN, tags, data limits and scrubber", async () => {
      const monitoring = await import("@/server/monitoring");
      await monitoring.startMonitoring();

      expect(sdk.init).toHaveBeenCalledTimes(1);
      const [options] = sdk.init.mock.calls[0] ?? [];
      expect(options).toMatchObject({
        dsn: DSN,
        environment: "preview",
        release: SHA,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpBodies: [],
          urlQueryParams: false,
          stackFrameVariables: false,
        },
      });
      expect(options).not.toHaveProperty("tracesSampleRate");
      expect(options).not.toHaveProperty("tunnel");
      // No trace headers on outgoing requests: an unset list means all.
      expect(options?.tracePropagationTargets).toEqual([]);
      // The scrubber cuts long strings after redacting them; the SDK's own
      // cut would come first.
      expect(options).not.toHaveProperty("maxValueLength");

      const scrubbed = options?.beforeSend?.(
        { type: undefined, message: "for jane@example.com" },
        {},
      );
      expect(scrubbed).toEqual({ type: undefined, message: "for [email]" });
    });

    it("reports a handled error with only the internal user id", async () => {
      const monitoring = await import("@/server/monitoring");
      const error = new Error("job failed");
      await monitoring.reportError(error, {
        userId: "3f2c9a8e-5b1d-4c7e-9f0a-1b2c3d4e5f60",
        tags: { job: "payouts" },
      });

      expect(sdk.captureException).toHaveBeenCalledWith(error, {
        user: { id: "3f2c9a8e-5b1d-4c7e-9f0a-1b2c3d4e5f60" },
        tags: { job: "payouts" },
      });
    });

    it("reports an error without context", async () => {
      const monitoring = await import("@/server/monitoring");
      const error = new Error("job failed");
      await monitoring.reportError(error);
      expect(sdk.captureException).toHaveBeenCalledWith(error, {});
    });

    it("hands Next.js's request errors to the SDK", async () => {
      const monitoring = await import("@/server/monitoring");
      await monitoring.reportRequestError(...requestError);
      expect(sdk.captureRequestError).toHaveBeenCalledWith(...requestError);
    });
  });
});
