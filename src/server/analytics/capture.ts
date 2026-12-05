import "server-only";

import { randomUUID } from "node:crypto";

import { headers } from "next/headers";
import { after } from "next/server";

import { PSEUDO_LOCALE } from "@/lib/pseudo-locale";
import { PUBLIC_LOCALES } from "@/i18n/locales";
import { hasConsent } from "@/server/consent";
import { reportError } from "@/server/monitoring";

import type { DeviceType, EventName, EventProperties } from "./catalog";
import {
  appVersion,
  readAnalyticsConfig,
  type AnalyticsConfig,
} from "./config";
import { newEventId } from "./event-id";
import { buildCaptureRequest, deliver, type OutgoingEvent } from "./posthog";
import { UUID_PATTERN, validateEvent, type RejectionReason } from "./validate";
import { deviceTypeOf, isBotUserAgent } from "./visitor";

// Sending an analytics event (P10-07, D-013, D-034). Server code calls
// `captureEvent` while handling a visitor's request, or
// `captureBackgroundEvent` where no visitor is involved (a Stripe webhook,
// a scan worker's callback, a scheduled job). Both check the event against
// the catalog, fill in the properties every event carries, and send it
// after the response with Next.js `after`, so analytics never slows a page
// or breaks one: neither function throws, and failures go to error
// monitoring as codes, never with the event's values.

/** What happened to an event. Callers may ignore it; tests read it. */
export type CaptureOutcome =
  /** No PostHog project is set, or its settings are invalid. Nothing was read or sent. */
  | "off"
  /** The request came from a bot, crawler or script. */
  | "skipped_bot"
  /** The event broke the catalog's rules; reported as a bug. */
  | "rejected"
  /** Will be sent once the response is done. */
  | "scheduled"
  /** Something unexpected went wrong before sending; reported. */
  | "failed";

interface BaseContext {
  /** The signed-in user's internal id (a uuid), or null when signed out. Never an email. */
  readonly userId: string | null;
  /** The locale the visitor or user sees, such as `en`. */
  readonly locale: string;
  /**
   * A uuid to send as `event_id`, for an event that may be sent again,
   * such as one from a webhook that can be delivered twice. PostHog keeps
   * one event per uuid. Defaults to a new id.
   */
  readonly eventId?: string;
}

export interface VisitorEventContext extends BaseContext {
  /**
   * The visitor's analytics session id. Sent only when they allowed
   * analytics cookies (`hasConsent("analytics")`); null otherwise.
   */
  readonly sessionId?: string | null;
}

export interface BackgroundEventContext extends BaseContext {
  /** When it happened, if not now, such as a Stripe event's creation time. */
  readonly occurredAt?: Date;
}

/** What a visitor's request adds to an event; null for background events. */
interface VisitorFacts {
  readonly deviceType: DeviceType;
  readonly analyticsConsent: boolean;
}

/** An opaque session token: letters, digits, `-` and `_`. */
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const KNOWN_LOCALES: readonly string[] = [...PUBLIC_LOCALES, PSEUDO_LOCALE];

/** The error reported for analytics problems; its message never holds a value. */
export class AnalyticsError extends Error {
  override readonly name = "AnalyticsError";
}

let reportedInvalidSettings = false;

/** Forgets that invalid settings were reported. Tests only. */
export function resetAnalyticsForTests(): void {
  reportedInvalidSettings = false;
}

/** Reports to error monitoring; never throws, whatever monitoring does. */
async function reportQuietly(
  message: string,
  tags: Record<string, string>,
): Promise<void> {
  try {
    await reportError(new AnalyticsError(message), { tags });
  } catch {
    // Monitoring failing must not break the request either.
  }
}

/**
 * The settings, or null when analytics is off. Invalid settings are
 * reported once per server process, naming the variable but not its value.
 */
async function activeConfig(): Promise<AnalyticsConfig | null> {
  const result = readAnalyticsConfig();
  if (result.status === "on") return result.config;
  if (result.status === "invalid" && !reportedInvalidSettings) {
    reportedInvalidSettings = true;
    await reportQuietly("Analytics settings are invalid; analytics is off", {
      analytics_setting: result.setting,
    });
  }
  return null;
}

/** A property name safe to put in a tag: catalog names are, anything else isn't. */
function tagSafe(name: string | undefined): string {
  return name !== undefined && /^[a-z_]{1,64}$/.test(name) ? name : "other";
}

async function reportRejection(
  event: string,
  reason: RejectionReason,
  property?: string,
): Promise<"rejected"> {
  await reportQuietly("Analytics event refused", {
    analytics_event: tagSafe(event),
    analytics_reason: reason,
    ...(property === undefined
      ? {}
      : { analytics_property: tagSafe(property) }),
  });
  return "rejected";
}

/** The context's own checks; the same strictness as the properties. */
function contextProblem(
  context: BaseContext & { sessionId?: string | null; occurredAt?: Date },
): string | null {
  if (context.userId !== null && !UUID_PATTERN.test(context.userId)) {
    return "user_id";
  }
  if (!KNOWN_LOCALES.includes(context.locale)) return "locale";
  if (context.eventId !== undefined && !UUID_PATTERN.test(context.eventId)) {
    return "event_id";
  }
  if (
    context.sessionId !== undefined &&
    context.sessionId !== null &&
    !SESSION_ID_PATTERN.test(context.sessionId)
  ) {
    return "session_id";
  }
  if (
    context.occurredAt !== undefined &&
    !(
      context.occurredAt instanceof Date &&
      Number.isFinite(context.occurredAt.getTime())
    )
  ) {
    return "occurred_at";
  }
  return null;
}

/** Schedules the send after the response; outside a request, sends now in the background. */
function sendLater(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    // `after` works only while Next.js handles a request. A caller outside
    // one (a script) still gets its event, without blocking.
    void task();
  }
}

async function deliverAndReport(
  config: AnalyticsConfig,
  event: OutgoingEvent,
  version: string,
): Promise<void> {
  const outcome = await deliver(buildCaptureRequest(config, event, version));
  if (outcome.ok) return;
  const tags: Record<string, string> = {
    analytics_event: event.event,
    analytics_failure: outcome.reason,
  };
  if (outcome.reason === "http_status") {
    tags.analytics_status = String(outcome.status);
  } else if (outcome.reason === "event_result") {
    tags.analytics_result = outcome.result;
  }
  await reportQuietly("Analytics event not delivered", tags);
}

/** Checks, fills in and schedules one event. */
async function capture(
  config: AnalyticsConfig,
  name: string,
  properties: unknown,
  context: VisitorEventContext & BackgroundEventContext,
  visitor: VisitorFacts | null,
): Promise<CaptureOutcome> {
  const validated = validateEvent(name, properties);
  if (!validated.ok) {
    return reportRejection(name, validated.reason, validated.property);
  }
  const problem = contextProblem(context);
  if (problem !== null) {
    return reportRejection(name, "invalid_context", problem);
  }

  const version = appVersion();
  // Before analytics consent nothing may identify a device or a session
  // (docs/EVENTS.md): the session id is dropped, and a signed-out visitor
  // gets a new random distinct id on every event, so no two events link up.
  const sessionId =
    visitor?.analyticsConsent === true ? (context.sessionId ?? null) : null;
  const event: OutgoingEvent = {
    event: name,
    uuid: context.eventId ?? newEventId(),
    distinctId: context.userId ?? randomUUID(),
    timestamp: (context.occurredAt ?? new Date()).toISOString(),
    processPersonProfile: context.userId !== null,
    properties: {
      ...validated.properties,
      user_id: context.userId,
      session_id: sessionId,
      locale: context.locale,
      device_type: visitor?.deviceType ?? null,
      app_version: version,
    },
  };
  sendLater(() => deliverAndReport(config, event, version));
  return "scheduled";
}

/**
 * Sends an event caused by the visitor whose request is being handled: a
 * search, a checkout, a sign-in. Reads the request's user agent (to skip
 * bots and to tell phones from desktops; neither is sent) and the visitor's
 * analytics consent. Call it from a Server Component, server action or
 * route handler, before the response is done.
 */
export async function captureEvent<N extends EventName>(
  name: N,
  properties: EventProperties<N>,
  context: VisitorEventContext,
): Promise<CaptureOutcome> {
  try {
    const config = await activeConfig();
    if (config === null) return "off";
    const requestHeaders = await headers();
    const userAgent = requestHeaders.get("user-agent");
    if (isBotUserAgent(userAgent)) return "skipped_bot";
    const visitor: VisitorFacts = {
      deviceType: deviceTypeOf(
        userAgent,
        requestHeaders.get("sec-ch-ua-mobile"),
      ),
      analyticsConsent: await hasConsent("analytics"),
    };
    return await capture(config, name, properties, context, visitor);
  } catch {
    await reportQuietly("Analytics event failed", {
      analytics_event: tagSafe(name),
    });
    return "failed";
  }
}

/**
 * Sends an event no visitor's request caused: a payment confirmed by a
 * Stripe webhook, a scan result from a worker, a payout from a scheduled
 * job. The request (from Stripe, a worker or the scheduler) says nothing
 * about the person, so there is no device type, no session id and no bot
 * check.
 */
export async function captureBackgroundEvent<N extends EventName>(
  name: N,
  properties: EventProperties<N>,
  context: BackgroundEventContext,
): Promise<CaptureOutcome> {
  try {
    const config = await activeConfig();
    if (config === null) return "off";
    return await capture(config, name, properties, context, null);
  } catch {
    await reportQuietly("Analytics event failed", {
      analytics_event: tagSafe(name),
    });
    return "failed";
  }
}
