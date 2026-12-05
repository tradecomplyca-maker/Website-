import "server-only";

import type { AnalyticsConfig } from "./config";
import { newEventId } from "./event-id";
import type { WireValue } from "./validate";

// The PostHog side of analytics (P10-07, D-016, D-034): the one file that
// knows PostHog's capture API, version 1 (`POST /i/v1/analytics/events`),
// called with `fetch`; no SDK. Swapping vendors means replacing this file.
//
// Each request carries one event. Events are sent after the response
// (Next.js `after`), so batching would only save requests, not time, and a
// batch across requests would need a queue that outlives a serverless
// function.

/** How long one delivery may take, including reading the answer. */
export const DELIVERY_TIMEOUT_MS = 2_000;

/** One event, ready to send. */
export interface OutgoingEvent {
  readonly event: string;
  /** `event_id`: PostHog drops a repeated uuid, so a retried event isn't counted twice. */
  readonly uuid: string;
  readonly distinctId: string;
  /** `occurred_at`, RFC 3339 in UTC with milliseconds. */
  readonly timestamp: string;
  /** False for signed-out visitors: no person profile is created. */
  readonly processPersonProfile: boolean;
  readonly properties: Readonly<Record<string, WireValue>>;
}

/** What the capture API is sent: the body and the headers it requires. */
export interface CaptureRequest {
  readonly url: string;
  /** The event's uuid, to find its result in the answer. */
  readonly eventUuid: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/** Why a delivery failed. Codes only: they become tags on an error report. */
export type DeliveryFailure =
  | { readonly reason: "timeout" | "network" | "malformed_response" }
  | { readonly reason: "http_status"; readonly status: number }
  | { readonly reason: "event_result"; readonly result: string };

export type DeliveryOutcome =
  { readonly ok: true } | ({ readonly ok: false } & DeliveryFailure);

/** Builds the request for one event (headers and body per PostHog's capture v1 docs). */
export function buildCaptureRequest(
  config: AnalyticsConfig,
  event: OutgoingEvent,
  appVersion: string,
  sentAt: Date = new Date(),
): CaptureRequest {
  const client = `ai-market-server/${appVersion}`;
  return {
    url: config.captureUrl,
    eventUuid: event.uuid,
    headers: {
      Authorization: `Bearer ${config.projectKey}`,
      "Content-Type": "application/json",
      "User-Agent": client,
      "PostHog-Sdk-Info": client,
      // A request id that a retry would repeat; there are no retries yet.
      "PostHog-Request-Id": newEventId(sentAt.getTime()),
      "PostHog-Attempt": "1",
      "PostHog-Request-Timestamp": sentAt.toISOString(),
    },
    body: JSON.stringify({
      created_at: sentAt.toISOString(),
      batch: [
        {
          event: event.event,
          uuid: event.uuid,
          distinct_id: event.distinctId,
          timestamp: event.timestamp,
          options: { process_person_profile: event.processPersonProfile },
          properties: {
            ...event.properties,
            // PostHog sees only our server's address, never a visitor's;
            // locating our server would make every event look like it
            // came from the data center.
            $geoip_disable: true,
          },
        },
      ],
    }),
  };
}

/**
 * The per-event result in a 200 answer: `ok`, `warning`, `drop` or `retry`.
 * PostHog keys results by the lowercase uuid, which is how ours are made.
 */
function resultFor(body: unknown, uuid: string): string | undefined {
  if (typeof body !== "object" || body === null || !("results" in body)) {
    return undefined;
  }
  const { results } = body;
  if (typeof results !== "object" || results === null) return undefined;
  const entry: unknown = Object.getOwnPropertyDescriptor(results, uuid)?.value;
  if (typeof entry !== "object" || entry === null || !("result" in entry)) {
    return undefined;
  }
  return typeof entry.result === "string" ? entry.result : undefined;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A PostHog result word, safe to use as a tag; anything else is "other". */
function resultCode(result: string): string {
  return /^[a-z_]{1,32}$/.test(result) ? result : "other";
}

function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

/** Sends one event. Never throws: every failure comes back as a code. */
export async function deliver(
  request: CaptureRequest,
): Promise<DeliveryOutcome> {
  try {
    const response = await fetch(request.url, {
      method: "POST",
      headers: request.headers,
      body: request.body,
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      // Never follow a redirect: events go to the allowed host or nowhere.
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) {
      await response.body?.cancel();
      return { ok: false, reason: "http_status", status: response.status };
    }
    // Read as text, so a timeout while reading still counts as a timeout,
    // and only then parse.
    const result = resultFor(
      parseJson(await response.text()),
      request.eventUuid,
    );
    if (result === undefined)
      return { ok: false, reason: "malformed_response" };
    // `warning` means stored, with a note for the project's settings page.
    if (result === "ok" || result === "warning") return { ok: true };
    return { ok: false, reason: "event_result", result: resultCode(result) };
  } catch (error) {
    return { ok: false, reason: isTimeout(error) ? "timeout" : "network" };
  }
}
