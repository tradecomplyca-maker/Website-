import "server-only";

import { SensitiveValue } from "@/server/crypto";

import {
  EVENT_CATALOG,
  isEventName,
  type EventName,
  type PropertySpec,
} from "./catalog";
import { cleanSearchQuery } from "./search-query";

// Strict, hand-written checks of an event's properties (P10-07, D-034; zod
// isn't a dependency). An event is sent only when it has exactly the
// properties the catalog lists, each of the right kind. Anything else is
// refused whole, never sent with the bad part dropped, because a wrong
// property is a bug in the calling code that should show up in error
// reports, not quietly in the data.

/** A property value as it goes to PostHog. */
export type WireValue = string | number | boolean | null | readonly string[];

/** Why an event was refused. Short codes: they go into error reports as tags. */
export type RejectionReason =
  | "unknown_event"
  | "unknown_property"
  | "missing_property"
  | "sensitive_value"
  | "looks_like_email"
  | "wrong_type"
  | "invalid_context";

export type ValidationResult =
  | { readonly ok: true; readonly properties: Record<string, WireValue> }
  | {
      readonly ok: false;
      readonly reason: RejectionReason;
      /** A property name from the catalog or our own code; never a value. */
      readonly property?: string;
    };

/** Something written like an email address, anywhere in a string. */
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CODE_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const CODE_MAX_LENGTH = 64;
const CURRENCY_PATTERN = /^[a-z]{3}$/;
const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/;
const FILTER_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;
const MAX_FILTERS = 20;

/** Whether a string looks like it holds an email address. */
export function looksLikeEmail(value: string): boolean {
  return EMAIL_LIKE.test(value);
}

/**
 * Leak checks that run before the kind is checked, so the report names the
 * real problem: a decrypted value or an email address where an id was
 * expected is a privacy bug, not just a type mismatch.
 */
function leakReason(value: unknown): RejectionReason | null {
  if (value instanceof SensitiveValue) return "sensitive_value";
  if (Array.isArray(value)) {
    for (const item of value) {
      const reason = leakReason(item);
      if (reason !== null) return reason;
    }
    return null;
  }
  if (typeof value === "string" && looksLikeEmail(value)) {
    return "looks_like_email";
  }
  return null;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isFilterList(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_FILTERS &&
    value.every((item) => typeof item === "string" && FILTER_PATTERN.test(item))
  );
}

/** The value to send, or undefined when it isn't of the property's kind. */
function wireValue(spec: PropertySpec, value: unknown): WireValue | undefined {
  switch (spec.kind) {
    case "uuid":
      return typeof value === "string" && UUID_PATTERN.test(value)
        ? value
        : undefined;
    case "code":
      return typeof value === "string" &&
        value.length <= CODE_MAX_LENGTH &&
        CODE_PATTERN.test(value)
        ? value
        : undefined;
    case "enum":
      return typeof value === "string" && spec.values.includes(value)
        ? value
        : undefined;
    case "currency":
      return typeof value === "string" && CURRENCY_PATTERN.test(value)
        ? value
        : undefined;
    case "version":
      return typeof value === "string" && VERSION_PATTERN.test(value)
        ? value
        : undefined;
    case "count":
      return isCount(value) ? value : undefined;
    case "rating":
      return isCount(value) && value >= 1 && value <= 5 ? value : undefined;
    case "boolean":
      return typeof value === "boolean" ? value : undefined;
    case "search_query":
      return typeof value === "string" ? cleanSearchQuery(value) : undefined;
    case "filters":
      return isFilterList(value) ? [...value] : undefined;
  }
}

/** A plain object, as callers pass properties: not an array, a Map or a class instance. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Checks an event's properties against the catalog and returns what to send. */
export function validateEvent(
  name: string,
  properties: unknown,
): ValidationResult {
  if (!isEventName(name)) return { ok: false, reason: "unknown_event" };
  if (!isPlainObject(properties)) return { ok: false, reason: "wrong_type" };
  const specs: Readonly<Record<string, PropertySpec>> =
    EVENT_CATALOG[name satisfies EventName].properties;

  for (const property of Object.keys(properties)) {
    if (!Object.prototype.hasOwnProperty.call(specs, property)) {
      return { ok: false, reason: "unknown_property", property };
    }
  }

  const wire: Record<string, WireValue> = {};
  for (const [property, spec] of Object.entries(specs)) {
    if (!Object.prototype.hasOwnProperty.call(properties, property)) {
      return { ok: false, reason: "missing_property", property };
    }
    const value = properties[property];
    // The search query is the one property allowed to contain an email:
    // it is cleaned instead of refused, because visitors type what they type.
    const leak = spec.kind === "search_query" ? null : leakReason(value);
    if (leak !== null) return { ok: false, reason: leak, property };
    if (value instanceof SensitiveValue) {
      return { ok: false, reason: "sensitive_value", property };
    }
    const checked = wireValue(spec, value);
    if (checked === undefined) {
      return { ok: false, reason: "wrong_type", property };
    }
    wire[property] = checked;
  }
  return { ok: true, properties: wire };
}
