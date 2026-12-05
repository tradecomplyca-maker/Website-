import { format, inspect } from "node:util";

import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readMonitoringConfig } from "@/lib/monitoring/config";
import { sharedSentryOptions } from "@/lib/monitoring/options";
import {
  DecryptionError,
  decryptField,
  encryptField,
  REDACTED,
  SensitiveValue,
  type FieldLocation,
} from "@/server/crypto";
import type { ErrorContext } from "@/server/monitoring";

import {
  clearFieldKeys,
  ENCRYPTION_KEY_1,
  useFieldKeys,
} from "./support/field-keys";

// Decrypted values must never reach logs, Sentry or analytics (P1-13, D-033).
// A plaintext that none of the scrubber's patterns would catch, so only the
// SensitiveValue wrapper keeps it out.
const PLAINTEXT = "Jane Quinn Seller, 12 Elm Street";
const LOCATION: FieldLocation = {
  table: "seller_profiles",
  column: "legal_name",
  rowId: "r1",
};

beforeEach(() => useFieldKeys());
afterEach(clearFieldKeys);

function decrypted(): SensitiveValue {
  return decryptField(encryptField(PLAINTEXT, LOCATION), LOCATION);
}

describe("SensitiveValue", () => {
  it("reveals the plaintext only on request", () => {
    expect(decrypted().reveal()).toBe(PLAINTEXT);
  });

  it.each<[string, (value: SensitiveValue) => unknown]>([
    ["String()", (value) => String(value)],
    ["a template literal", (value) => `name: ${value}`],
    ["string concatenation", (value) => "name: " + value],
    ["toString()", (value) => value.toString()],
    ["JSON.stringify", (value) => JSON.stringify({ user: { name: value } })],
    ["util.inspect", (value) => inspect({ name: value }, { depth: 10 })],
    [
      "console-style formatting",
      (value) => format("%s %o %O %j", value, value, value, value),
    ],
    [
      "Object.keys and entries",
      (value) => JSON.stringify([Object.keys(value), Object.entries(value)]),
    ],
    ["spreading", (value) => JSON.stringify({ ...value })],
    ["structuredClone", (value) => inspect(structuredClone(value))],
  ])("prints as [redacted] through %s", (_, print) => {
    const printed = String(print(decrypted()));
    expect(printed).not.toContain(PLAINTEXT);
    expect(printed).not.toContain("Jane");
  });

  it("says [redacted] where it is printed", () => {
    expect(`${decrypted()}`).toBe(REDACTED);
    expect(JSON.stringify({ v: decrypted() })).toBe(`{"v":"${REDACTED}"}`);
    expect(inspect(decrypted())).toBe(REDACTED);
  });

  it("can't be changed after it is made", () => {
    expect(Object.isFrozen(decrypted())).toBe(true);
  });

  it("keeps a console.log safe", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      console.log("loaded seller", decrypted(), { name: decrypted() });
      const printed = log.mock.calls
        .map((args) => format(...(args as unknown[])))
        .join("\n");
      expect(printed).toContain(REDACTED);
      expect(printed).not.toContain(PLAINTEXT);
    } finally {
      log.mockRestore();
    }
  });
});

describe("DecryptionError", () => {
  it("carries no plaintext, ciphertext, key or cause", () => {
    const stored = encryptField(PLAINTEXT, LOCATION);
    let caught: unknown;
    try {
      decryptField(stored, { ...LOCATION, rowId: "r2" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(DecryptionError);
    const error = caught as DecryptionError;
    expect(error.cause).toBeUndefined();
    const printed = [
      error.message,
      String(error),
      inspect(error, { depth: 10 }),
      JSON.stringify(error),
    ].join("\n");
    for (const part of stored.split(".").slice(2)) {
      expect(printed).not.toContain(part);
    }
    expect(printed).not.toContain(PLAINTEXT);
    expect(printed).not.toContain(ENCRYPTION_KEY_1);
    expect(error.message).toBe("The encrypted field could not be decrypted.");
  });
});

describe("error reports", () => {
  it("allow only strings as tags, so a SensitiveValue can't be one", () => {
    const value = decrypted();
    // @ts-expect-error a SensitiveValue is not a tag value
    const context: ErrorContext = { tags: { name: value } };
    expect(context).toBeDefined();
    const safe: ErrorContext = { tags: { name: String(value) } };
    expect(safe.tags?.name).toBe(REDACTED);
  });

  it("never carry a decrypted value through Sentry's pipeline and our scrubber", async () => {
    // A real Sentry client with our shared options (beforeSend and
    // beforeBreadcrumb run the scrubber) and a transport that keeps each
    // envelope in memory instead of sending it.
    const config = readMonitoringConfig({
      dsn: `https://${"0123456789abcdef".repeat(2)}@o1.ingest.us.sentry.io/1`,
      environment: "preview",
      release: undefined,
    });
    if (config === null) {
      throw new Error("The test DSN should be valid.");
    }
    const sent: string[] = [];
    const client = new Sentry.NodeClient({
      ...sharedSentryOptions(config),
      integrations: [],
      stackParser: Sentry.defaultStackParser,
      transport: () => ({
        send: async (envelope) => {
          sent.push(JSON.stringify(envelope));
          return {};
        },
        flush: async () => true,
      }),
    });
    const scope = new Sentry.Scope();
    scope.setClient(client);
    client.init();

    const value = decrypted();
    scope.addBreadcrumb({
      category: "console",
      message: `loaded ${value}`,
      data: { arguments: [value, { name: value }] },
    });
    scope.setExtra("seller", { name: value });
    scope.setContext("row", { name: value });
    scope.setTag("name", String(value));
    scope.captureException(new Error(`Payout failed for ${value}`));
    await client.flush(2000);

    expect(sent).toHaveLength(1);
    const [envelope = ""] = sent;
    // Each place the value was put arrives, as [redacted].
    expect(envelope).toContain('"value":"Payout failed for [redacted]"');
    expect(envelope).toContain('"message":"loaded [redacted]"');
    expect(envelope).toContain('"extra":{"seller":{"name":"[redacted]"}}');
    expect(envelope).toContain('"row":{"name":"[redacted]"}');
    expect(envelope).toContain('"tags":{"name":"[redacted]"}');
    expect(envelope).not.toContain(PLAINTEXT);
    expect(envelope).not.toContain("Jane");
  });
});
