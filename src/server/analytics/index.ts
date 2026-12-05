import "server-only";

// Product analytics (P10-07, D-013, D-034): server-side events to PostHog,
// behind this one interface (D-016). Events and their properties are listed
// in docs/EVENTS.md and in ./catalog.ts, which a unit test keeps equal.
//
// Emit an event with `captureEvent` while handling a visitor's request, or
// `captureBackgroundEvent` from a webhook, worker callback or job. Off, with
// no network calls, until POSTHOG_PROJECT_KEY and POSTHOG_HOST are set.

export {
  AnalyticsError,
  captureBackgroundEvent,
  captureEvent,
  resetAnalyticsForTests,
  type BackgroundEventContext,
  type CaptureOutcome,
  type VisitorEventContext,
} from "./capture";
export {
  COMMON_PROPERTIES,
  DEVICE_TYPES,
  EVENT_CATALOG,
  type DeviceType,
  type EventName,
  type EventProperties,
} from "./catalog";
export { ALLOWED_POSTHOG_HOSTS } from "./config";
