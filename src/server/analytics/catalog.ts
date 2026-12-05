import "server-only";

// The analytics events the server sends (P10-07, D-034), written by hand
// from docs/EVENTS.md. A unit test parses that file and fails when the two
// differ, so an event or property can't be added to one and not the other.
//
// Only events EVENTS.md lists as "sent from server" are here. Browser
// events (views and clicks) arrive with their own task, after analytics
// consent, and join the catalog then.
//
// Every property has a narrow kind instead of "any string": ids must be
// uuids, codes are snake_case words, money is whole minor units. A narrow
// kind is the main leak guard, since free text (a name, an email, a
// message) can't pass it. The only free text is the search query, which is
// cleaned before it is sent (search-query.ts).

/** How one property's value is checked, and what TypeScript expects for it. */
export type PropertySpec =
  /** A lowercase canonical uuid, such as a listing's primary key. */
  | { readonly kind: "uuid" }
  /** A snake_case word, such as a reason code or a Stripe payment method type. */
  | { readonly kind: "code" }
  /** One of the values EVENTS.md lists for the property. */
  | { readonly kind: "enum"; readonly values: readonly string[] }
  /** A three-letter lowercase ISO 4217 code, as Stripe writes it. */
  | { readonly kind: "currency" }
  /** A listing version label, such as `1.4.0`. */
  | { readonly kind: "version" }
  /** A whole number from 0: counts, amounts in minor units, durations. */
  | { readonly kind: "count" }
  /** A review rating, a whole number from 1 to 5. */
  | { readonly kind: "rating" }
  | { readonly kind: "boolean" }
  /** What a visitor typed into search; cleaned and shortened before sending. */
  | { readonly kind: "search_query" }
  /** Active search filters as short tokens, such as `price:0-1000`. */
  | { readonly kind: "filters" };

type EventSpec = {
  readonly properties: Readonly<Record<string, PropertySpec>>;
};

const uuid = { kind: "uuid" } as const;
const code = { kind: "code" } as const;
const currency = { kind: "currency" } as const;
const version = { kind: "version" } as const;
const count = { kind: "count" } as const;
const searchQuery = { kind: "search_query" } as const;
const filters = { kind: "filters" } as const;

/** Every server event and its properties, in the order of docs/EVENTS.md. */
export const EVENT_CATALOG = {
  // Buyer events
  search_performed: {
    properties: {
      query: searchQuery,
      result_count: count,
      filters,
      sort: code,
    },
  },
  search_no_results: { properties: { query: searchQuery, filters } },
  checkout_started: {
    properties: { cart_value_cents: count, currency, item_count: count },
  },
  purchase_completed: {
    properties: {
      order_id: uuid,
      value_cents: count,
      currency,
      item_count: count,
      payment_method_type: code,
      is_first_purchase: { kind: "boolean" },
    },
  },
  download_started: { properties: { listing_id: uuid, version } },
  license_activated: { properties: { listing_id: uuid, version } },
  refund_requested: { properties: { order_id: uuid, reason_code: code } },
  refund_completed: {
    properties: { order_id: uuid, amount_cents: count, currency },
  },
  review_submitted: {
    properties: { listing_id: uuid, rating: { kind: "rating" } },
  },
  question_asked: { properties: { listing_id: uuid } },

  // Account events
  sign_up_completed: {
    properties: {
      method: {
        kind: "enum",
        values: ["github", "google", "email", "passkey"],
      },
      intent: { kind: "enum", values: ["buy", "sell"] },
    },
  },
  sign_in_completed: { properties: { method: code } },
  two_factor_enabled: {
    properties: { factor: { kind: "enum", values: ["passkey", "totp"] } },
  },

  // Seller events
  seller_onboarding_started: { properties: {} },
  seller_onboarding_completed: { properties: { duration_seconds: count } },
  listing_submitted: {
    properties: {
      listing_id: uuid,
      listing_type: code,
      department_id: uuid,
      version,
    },
  },
  scan_completed: {
    properties: {
      listing_id: uuid,
      version,
      risk: code,
      decision: code,
      finding_count: count,
      duration_ms: count,
    },
  },
  listing_published: {
    properties: {
      listing_id: uuid,
      version,
      approved_by: { kind: "enum", values: ["scan", "admin"] },
    },
  },
  payout_sent: { properties: { amount_cents: count, currency } },

  // Trust and safety events
  listing_rejected: {
    properties: { listing_id: uuid, version, rule_code: code },
  },
  listing_pulled: {
    properties: { listing_id: uuid, reason_code: code, buyers_alerted: count },
  },
  report_submitted: { properties: { listing_id: uuid, reason_code: code } },
  dispute_opened: { properties: { order_id: uuid, reason_code: code } },
  appeal_decided: { properties: { listing_id: uuid, outcome: code } },
} as const satisfies Readonly<Record<string, EventSpec>>;

export type EventName = keyof typeof EVENT_CATALOG;

/** The TypeScript type a property of this kind takes. */
type ValueOf<S> = S extends {
  readonly kind: "enum";
  readonly values: readonly (infer V)[];
}
  ? V
  : S extends { readonly kind: "count" | "rating" }
    ? number
    : S extends { readonly kind: "boolean" }
      ? boolean
      : S extends { readonly kind: "filters" }
        ? readonly string[]
        : string;

/** Exactly the properties EVENTS.md lists for an event, each required. */
export type EventProperties<N extends EventName> = {
  readonly [P in keyof (typeof EVENT_CATALOG)[N]["properties"]]: ValueOf<
    (typeof EVENT_CATALOG)[N]["properties"][P]
  >;
};

/** Whether a runtime string names a catalog event. */
export function isEventName(name: string): name is EventName {
  return Object.prototype.hasOwnProperty.call(EVENT_CATALOG, name);
}

/** The properties every event carries (docs/EVENTS.md), filled in by this module. */
export const COMMON_PROPERTIES = [
  "event_id",
  "occurred_at",
  "user_id",
  "session_id",
  "locale",
  "device_type",
  "app_version",
] as const;

/** The device classes EVENTS.md lists; null when no visitor request is involved. */
export const DEVICE_TYPES = ["desktop", "tablet", "phone"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];
