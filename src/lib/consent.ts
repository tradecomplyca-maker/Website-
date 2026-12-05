// Cookie consent (P0-14, D-032): which optional cookie categories a visitor
// allows, how the choice is stored in a first-party cookie, and how the
// form that saves it is read. Pure, so the server action, the server-side
// reader and the tests share one definition.
//
// Necessary cookies (this one, the theme choice) need no consent and have
// no category here. Everything else is off until the visitor turns it on.

/** The optional categories, in the order the cookie stores them. */
export const CONSENT_CATEGORIES = ["analytics"] as const;
export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];

/** Whether each optional category is allowed. */
export type ConsentChoices = Readonly<Record<ConsentCategory, boolean>>;

/**
 * Choices from a rule per category. Written out key by key, so adding a
 * category fails the typecheck here until it is handled.
 */
function choicesFrom(
  isAllowed: (category: ConsentCategory) => boolean,
): ConsentChoices {
  return { analytics: isAllowed("analytics") };
}

/** Nothing optional allowed: the default before a choice, and a reject. */
export const NECESSARY_ONLY: ConsentChoices = choicesFrom(() => false);

/**
 * The cookie's format version. Bump it whenever a category is added or its
 * purpose changes: every stored choice then reads as missing, so visitors
 * are asked again instead of a choice being stretched to cover something
 * they never saw.
 */
export const CONSENT_VERSION = 1;

/** First-party, read only by the server. */
export const CONSENT_COOKIE = "consent";

/**
 * How long a choice lasts: 180 days, after which the visitor is asked
 * again. The browser drops the cookie then, and the parser also refuses an
 * older timestamp, so a cookie kept past its expiry still doesn't count.
 */
export const CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

/** A clock running a little ahead of the server's is not tampering. */
const CLOCK_SKEW_SECONDS = 5 * 60;

/** A stored choice: what was allowed and when (Unix seconds, UTC). */
export interface StoredConsent {
  readonly choices: ConsentChoices;
  readonly decidedAt: number;
}

const NONE = "none";

/**
 * The cookie value: `v1.<allowed categories joined by "-", or "none">.<Unix
 * seconds>`, such as `v1.analytics.1764892800` or `v1.none.1764892800`.
 * Only letters, digits and dots, so it needs no encoding.
 */
export function serializeConsent(
  choices: ConsentChoices,
  decidedAt: Date,
): string {
  const allowed = CONSENT_CATEGORIES.filter((category) => choices[category]);
  const seconds = Math.floor(decidedAt.getTime() / 1000);
  return `v${CONSENT_VERSION}.${allowed.length ? allowed.join("-") : NONE}.${seconds}`;
}

/**
 * Reads a stored choice, or null when there is none to honor: no cookie, an
 * older version, an expired or future timestamp, or any value this code
 * didn't write (unknown or repeated categories, extra parts). A null asks
 * the visitor again with everything optional off, so a damaged or edited
 * cookie can never turn a category on.
 */
export function parseConsentCookie(
  value: string | undefined,
  now: Date,
): StoredConsent | null {
  if (value === undefined) return null;
  // Numbers without leading zeros, as serializeConsent writes them.
  const match = /^v([1-9]\d{0,3})\.([a-z-]{1,64})\.([1-9]\d{0,11})$/.exec(
    value,
  );
  if (match === null) return null;
  const [, version, list, timestamp] = match;
  if (Number(version) !== CONSENT_VERSION) return null;

  const decidedAt = Number(timestamp);
  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (
    decidedAt > nowSeconds + CLOCK_SKEW_SECONDS ||
    decidedAt <= nowSeconds - CONSENT_MAX_AGE_SECONDS
  ) {
    return null;
  }

  const allowed = list === NONE ? [] : (list ?? "").split("-");
  const known = new Set<string>(CONSENT_CATEGORIES);
  if (
    allowed.some((category) => !known.has(category)) ||
    new Set(allowed).size !== allowed.length
  ) {
    return null;
  }
  return {
    choices: choicesFrom((category) => allowed.includes(category)),
    decidedAt,
  };
}

/** The form value that allows a category; `denied` (or no value) refuses it. */
export const CONSENT_GRANTED = "granted";
export const CONSENT_DENIED = "denied";

/**
 * Reads the consent form: one field per category, named after it, holding
 * `granted` or `denied`. The banner's buttons submit `granted` or `denied`
 * for every category; the settings dialog's checkboxes submit `granted`
 * when ticked and nothing when not, which counts as `denied`. Any other
 * value, or a field sent twice, makes the whole form invalid (null), so
 * nothing is saved from input this code didn't produce.
 */
export function parseConsentForm(
  form: Pick<FormData, "getAll">,
): ConsentChoices | null {
  const granted = new Set<ConsentCategory>();
  for (const category of CONSENT_CATEGORIES) {
    const values = form.getAll(category);
    if (values.length > 1) return null;
    const [value] = values;
    if (value === CONSENT_GRANTED) {
      granted.add(category);
    } else if (value !== undefined && value !== CONSENT_DENIED) {
      return null;
    }
  }
  return choicesFrom((category) => granted.has(category));
}

/**
 * Where the choices in effect came from: the visitor's own saved choice, the
 * browser's Global Privacy Control signal, or the default before any choice.
 */
export type ConsentSource = "saved" | "gpc" | "default";

export interface ConsentState {
  readonly choices: ConsentChoices;
  readonly source: ConsentSource;
}

/**
 * The choices in effect for a request. A saved choice wins, because the
 * visitor made it on this site. Without one, a Global Privacy Control
 * signal (`Sec-GPC: 1`) is a refusal of everything optional, and the
 * banner doesn't ask; otherwise everything optional is off and the banner
 * asks.
 */
export function effectiveConsent(
  stored: StoredConsent | null,
  globalPrivacyControl: boolean,
): ConsentState {
  if (stored !== null) return { choices: stored.choices, source: "saved" };
  return {
    choices: NECESSARY_ONLY,
    source: globalPrivacyControl ? "gpc" : "default",
  };
}

/** Whether the banner asks: only before any choice and without a GPC signal. */
export function needsConsentPrompt(state: ConsentState): boolean {
  return state.source === "default";
}

/** Global Privacy Control's request header is exactly `1` when it is on. */
export function isGlobalPrivacyControlOn(header: string | null): boolean {
  return header?.trim() === "1";
}

/** What the consent server action returns, and the state the page starts from. */
export interface ConsentActionState {
  readonly consent: ConsentState;
  /** True when the form was refused; the choices in effect are unchanged. */
  readonly error: boolean;
}
