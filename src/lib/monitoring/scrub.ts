// Removes personal data and secrets from error reports before they leave the
// browser or the server (P0-09a, D-025). Sentry is set up to collect little in
// the first place (./options.ts); this is the safety net for what an error
// message, a breadcrumb or a URL carries by accident. Pure, so the browser,
// the Node.js and edge servers and the tests share it.

import type {
  Breadcrumb,
  Contexts,
  Event,
  Exception,
  RequestEventData,
  StackFrame,
  User,
} from "@sentry/nextjs";

export const FILTERED = "[Filtered]";
export const TRUNCATED = "[truncated]";

/**
 * Longest string a report keeps. Longer strings are redacted first and cut
 * afterwards, so the cut never splits a secret into a piece the patterns
 * below no longer recognize.
 */
export const MAX_STRING_LENGTH = 8192;

/**
 * Strings longer than this are dropped whole instead of redacted, so
 * scrubbing stays fast whatever an error or a log line carries.
 */
export const MAX_SCRUBBED_LENGTH = 65_536;

/** True for a run of characters that looks random: upper case, lower case and digits mixed. */
function looksRandom(run: string): boolean {
  return /[A-Z]/.test(run) && /[a-z]/.test(run) && /[0-9]/.test(run);
}

function isIpv4(text: string): boolean {
  const octets = text.split(".");
  return (
    octets.length === 4 &&
    octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
  );
}

/**
 * True for an IPv6 address: eight groups of up to four hex digits, or fewer
 * with one `::`, optionally ending in an IPv4 address. At least two groups,
 * so a lone `::` in text, such as C++'s scope operator, stays.
 */
function isIpv6(text: string): boolean {
  const halves = text.split("::");
  if (halves.length > 2) {
    return false;
  }
  const groups = halves.flatMap((half) => (half === "" ? [] : half.split(":")));
  let count = 0;
  for (const [index, group] of groups.entries()) {
    if (index === groups.length - 1 && group.includes(".")) {
      if (!isIpv4(group)) {
        return false;
      }
      count += 2;
    } else if (/^[0-9A-Fa-f]{1,4}$/.test(group)) {
      count += 1;
    } else {
      return false;
    }
  }
  return count >= 2 && (halves.length === 2 ? count <= 7 : count === 8);
}

// Applied in order: query values and URL credentials first, so the patterns
// after them see what's left, and the known key formats before the generic
// hex and base64 runs that would also match them. Every repetition that can
// start anywhere in a string has an upper bound, so each pattern runs in
// time proportional to the string's length.
const REDACTIONS: ReadonlyArray<(text: string) => string> = [
  // Values in query strings, and in fragments such as Supabase's
  // #access_token=...; the names stay, so a report still shows which
  // parameters were there.
  (text) => text.replace(/([?&#][^\s=&#?]{1,256}=)[^\s&#]*/g, `$1${FILTERED}`),
  // Credentials in a URL: https://user:password@host.
  (text) =>
    text.replace(
      /\b([a-z][a-z0-9+.-]{0,31}:\/\/)[^\s/@]{1,1024}@/gi,
      `$1${FILTERED}@`,
    ),
  // Email addresses, also with letters outside ASCII (josé@exämple.de) and
  // percent-encoded in a URL path (jane%40example.com). The top-level domain
  // starts with a letter, so a package version such as next@16.5.10 stays.
  (text) =>
    text.replace(
      /[^\s@<>()[\]{}"'`,;:\\/=?&#|]{1,64}(?:@|%40)[^\s@<>()[\]{}"'`,;:\\/=?&#|%]{1,253}\.\p{L}[\p{L}\p{N}-]{1,62}/gu,
      "[email]",
    ),
  // IP addresses, the visitor's above all. IPv6 first, so an IPv4 address
  // inside one goes with it. An IPv4-shaped version after a slash, as in a
  // user agent's Chrome/131.0.0.0, stays; one in a URL's host goes.
  (text) =>
    text.replace(
      /(^|[^\w:.])((?:[0-9A-Fa-f]{1,4})?(?::[0-9A-Fa-f]{0,4}){2,7}(?:\.\d{1,3}){0,3})(?![\w:]|\.\d)/g,
      (match, before: string, address: string) =>
        isIpv6(address) ? `${before}[ip]` : match,
    ),
  (text) =>
    text.replace(
      /(^|\/\/|[^\w./-])(\d{1,3}(?:\.\d{1,3}){3})(?!\w|\.\d)/g,
      (match, before: string, address: string) =>
        isIpv4(address) ? `${before}[ip]` : match,
    ),
  // HTTP authorization values.
  (text) =>
    text.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, `Bearer ${FILTERED}`),
  (text) =>
    text.replace(/\bBasic\s+[A-Za-z0-9+/]{8,}=*/gi, `Basic ${FILTERED}`),
  // JSON Web Tokens: a base64url header, which always starts with {", and
  // two more parts.
  (text) =>
    text.replace(
      /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
      "[jwt]",
    ),
  // Keys with a known prefix: Stripe (secret, restricted, publishable and
  // webhook signing), our own API keys, Supabase, GitHub, Sentry and Resend.
  (text) =>
    text.replace(
      /\b(?:(?:sk|rk|pk)_(?:test|live)_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9+/=]{8,}|ak_(?:test|live)_[A-Za-z0-9_-]{8,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sntry[su]_[A-Za-z0-9+/=_-]{20,}|re_[A-Za-z0-9_]{20,})/g,
      "[key]",
    ),
  // Hexadecimal runs of 128 bits or more: hashes, tokens and keys. Shorter
  // runs, such as the hashes in build file names, stay readable.
  (text) => text.replace(/\b[0-9A-Fa-f]{32,}\b/g, "[secret]"),
  // Base64 and base64url runs of 32 characters or more that look random.
  // Words, file paths and UUIDs (no upper case) are left alone. No
  // lookbehind, which Safari only has from 16.4.
  (text) =>
    text.replace(
      /(^|[^A-Za-z0-9+/_-])([A-Za-z0-9+/_-]{32,}={0,2})(?![A-Za-z0-9+/=_-])/g,
      (match, before: string, run: string) =>
        looksRandom(run) ? `${before}[secret]` : match,
    ),
  // Card-number-like runs: 13 to 19 digits, optionally grouped with spaces
  // or dashes. No Luhn check, so a mistyped card number goes too, and so
  // does a 13-digit millisecond timestamp in a message.
  (text) => text.replace(/\b\d(?:[ -]?\d){12,18}\b/g, "[card]"),
];

// Keys whose values are secret whatever they look like.
const SENSITIVE_KEY_PATTERN =
  /pass(?:word|wd|phrase)|secret|token|authorization|cookie|api[_-]?key|credential|private[_-]?key|card[_-]?number|cvc|cvv/i;

// Request headers worth keeping to debug an error. Everything else, Cookie,
// Authorization and Set-Cookie included, is dropped.
const ALLOWED_HEADERS = new Set(["user-agent", "referer", "content-type"]);

// Sentry trims an event to depth 3 before beforeSend, but breadcrumbs reach
// beforeBreadcrumb untrimmed, so the walk has its own limit.
const MAX_DEPTH = 10;

/**
 * Redacts every personal or secret-looking part of a string, then cuts it to
 * MAX_STRING_LENGTH. A string over MAX_SCRUBBED_LENGTH is dropped whole.
 */
export function redactString(value: string): string {
  if (value.length > MAX_SCRUBBED_LENGTH) {
    return TRUNCATED;
  }
  const redacted = REDACTIONS.reduce((text, redact) => redact(text), value);
  return redacted.length > MAX_STRING_LENGTH
    ? `${redacted.slice(0, MAX_STRING_LENGTH)} ${TRUNCATED}`
    : redacted;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * A scrubbed copy of any value: strings redacted, values under sensitive
 * keys filtered, arrays and plain objects walked. Other objects, such as an
 * Error logged to the console, are left for Sentry to turn into plain data,
 * which beforeSend scrubs. The input is never changed: breadcrumb data can
 * hold the app's own objects.
 */
function scrubValue(value: unknown, depth: number, seen: Set<object>): unknown {
  if (typeof value === "string") {
    return redactString(value);
  }
  if (!Array.isArray(value) && !isPlainObject(value)) {
    return value;
  }
  if (depth >= MAX_DEPTH || seen.has(value)) {
    return FILTERED;
  }
  seen.add(value);
  const result = Array.isArray(value)
    ? value.map((item) => scrubValue(item, depth + 1, seen))
    : scrubEntries(value, depth, seen);
  seen.delete(value);
  return result;
}

/**
 * A key, redacted like any other string: code that logs a map keyed by email
 * address puts the address in the key. Two keys that redact alike, or a
 * redacted key and a key already there, stay apart with a number.
 */
function scrubKey(key: string, taken: Record<string, unknown>): string {
  const redacted = redactString(key);
  if (!Object.hasOwn(taken, redacted)) {
    return redacted;
  }
  let suffix = 2;
  while (Object.hasOwn(taken, `${redacted} ${suffix}`)) {
    suffix += 1;
  }
  return `${redacted} ${suffix}`;
}

function scrubEntries(
  record: Record<string, unknown>,
  depth: number,
  seen: Set<object>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    // Sensitive or not is decided on the key as written.
    result[scrubKey(key, result)] = SENSITIVE_KEY_PATTERN.test(key)
      ? FILTERED
      : scrubValue(value, depth + 1, seen);
  }
  return result;
}

/** A scrubbed copy of a record of arbitrary data. */
export function scrubRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  return scrubEntries(record, 0, new Set([record]));
}

/**
 * Keeps the parameter names of a query string, redacted like any text, and
 * drops their values.
 */
function scrubQueryString(
  query: NonNullable<RequestEventData["query_string"]>,
): NonNullable<RequestEventData["query_string"]> {
  if (typeof query === "string") {
    return query
      .split("&")
      .map((pair) =>
        pair.includes("=")
          ? `${redactString(pair.slice(0, pair.indexOf("=")))}=${FILTERED}`
          : redactString(pair),
      )
      .join("&");
  }
  if (Array.isArray(query)) {
    return query.map(([name]): [string, string] => [
      redactString(name),
      FILTERED,
    ]);
  }
  const scrubbed: Record<string, string> = {};
  for (const name of Object.keys(query)) {
    scrubbed[scrubKey(name, scrubbed)] = FILTERED;
  }
  return scrubbed;
}

function scrubRequest(request: RequestEventData): RequestEventData {
  const scrubbed: RequestEventData = { ...request };
  // Cookies, bodies and the server's environment are dropped whole.
  delete scrubbed.cookies;
  delete scrubbed.data;
  delete scrubbed.env;
  if (request.url !== undefined) {
    scrubbed.url = redactString(request.url);
  }
  if (request.query_string !== undefined) {
    scrubbed.query_string = scrubQueryString(request.query_string);
  }
  if (request.headers !== undefined) {
    scrubbed.headers = Object.fromEntries(
      Object.entries(request.headers)
        .filter(([name]) => ALLOWED_HEADERS.has(name.toLowerCase()))
        .map(([name, value]) => [name, redactString(value)]),
    );
  }
  return scrubbed;
}

/**
 * Only the pseudonymous internal id stays, the one link to a user that
 * CLAUDE.md allows: no email, name, username or IP address.
 */
function scrubUser(user: User): User | undefined {
  const { id } = user;
  if (typeof id === "number") {
    return { id };
  }
  return typeof id === "string" ? { id: redactString(id) } : undefined;
}

function scrubContexts(contexts: Contexts): Contexts {
  const scrubbed: Contexts = {};
  for (const [name, context] of Object.entries(contexts)) {
    // The trace context holds the ids that link events, which the hex
    // pattern would remove.
    scrubbed[scrubKey(name, scrubbed)] =
      name === "trace" || context === undefined
        ? context
        : scrubRecord(context);
  }
  return scrubbed;
}

/**
 * A stack frame without its local variables, which can hold anything, and
 * with its file and module names redacted: a frame from an inline script or
 * a thrown non-Error value is named after the page's address, query and
 * fragment included. Line and column numbers and function names stay.
 */
function scrubFrame(frame: StackFrame): StackFrame {
  const scrubbed = { ...frame };
  delete scrubbed.vars;
  if (frame.filename !== undefined) {
    scrubbed.filename = redactString(frame.filename);
  }
  if (frame.abs_path !== undefined) {
    scrubbed.abs_path = redactString(frame.abs_path);
  }
  if (frame.module !== undefined) {
    scrubbed.module = redactString(frame.module);
  }
  return scrubbed;
}

function scrubException(exception: Exception): Exception {
  const scrubbed: Exception = { ...exception };
  // The type is the error's name, which code can set to anything.
  if (exception.type !== undefined) {
    scrubbed.type = redactString(exception.type);
  }
  if (exception.value !== undefined) {
    scrubbed.value = redactString(exception.value);
  }
  if (exception.module !== undefined) {
    scrubbed.module = redactString(exception.module);
  }
  if (exception.mechanism?.data !== undefined) {
    scrubbed.mechanism = {
      ...exception.mechanism,
      data: Object.fromEntries(
        Object.entries(exception.mechanism.data).map(([key, value]) => [
          key,
          typeof value === "string" ? redactString(value) : value,
        ]),
      ),
    };
  }
  if (exception.stacktrace?.frames !== undefined) {
    scrubbed.stacktrace = {
      ...exception.stacktrace,
      frames: exception.stacktrace.frames.map(scrubFrame),
    };
  }
  return scrubbed;
}

/** A scrubbed copy of a breadcrumb. */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const scrubbed: Breadcrumb = { ...breadcrumb };
  if (breadcrumb.message !== undefined) {
    scrubbed.message = redactString(breadcrumb.message);
  }
  if (breadcrumb.data !== undefined) {
    scrubbed.data = scrubRecord(breadcrumb.data);
  }
  return scrubbed;
}

/**
 * A scrubbed copy of an event. What Sentry needs to group and link events is
 * kept as it is: the event id, release, environment, SDK and debug
 * information, trace ids and the locations in stack frames.
 */
export function scrubEvent<T extends Event>(event: T): T {
  const changes: Partial<Event> = {};
  if (event.message !== undefined) {
    changes.message = redactString(event.message);
  }
  if (event.logentry !== undefined) {
    const { message, params } = event.logentry;
    changes.logentry = {
      ...event.logentry,
      ...(message !== undefined && { message: redactString(message) }),
      ...(params !== undefined && {
        params: params.map((param) => scrubValue(param, 0, new Set())),
      }),
    };
  }
  if (event.transaction !== undefined) {
    changes.transaction = redactString(event.transaction);
  }
  if (event.fingerprint !== undefined) {
    changes.fingerprint = event.fingerprint.map(redactString);
  }
  if (event.request !== undefined) {
    changes.request = scrubRequest(event.request);
  }
  if (event.exception?.values !== undefined) {
    changes.exception = {
      ...event.exception,
      values: event.exception.values.map(scrubException),
    };
  }
  if (event.threads !== undefined) {
    changes.threads = {
      values: event.threads.values.map((thread) =>
        thread.stacktrace?.frames === undefined
          ? thread
          : {
              ...thread,
              stacktrace: {
                ...thread.stacktrace,
                frames: thread.stacktrace.frames.map(scrubFrame),
              },
            },
      ),
    };
  }
  if (event.breadcrumbs !== undefined) {
    changes.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  }
  if (event.contexts !== undefined) {
    changes.contexts = scrubContexts(event.contexts);
  }
  if (event.tags !== undefined) {
    const tags: NonNullable<Event["tags"]> = {};
    for (const [key, value] of Object.entries(event.tags)) {
      tags[scrubKey(key, tags)] = SENSITIVE_KEY_PATTERN.test(key)
        ? FILTERED
        : typeof value === "string"
          ? redactString(value)
          : value;
    }
    changes.tags = tags;
  }
  if (event.extra !== undefined) {
    changes.extra = scrubRecord(event.extra);
  }
  if (event.user !== undefined) {
    // Undefined drops the field when the event is serialized.
    changes.user = scrubUser(event.user);
  }
  return { ...event, ...changes };
}
