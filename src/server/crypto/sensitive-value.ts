import "server-only";

import { inspect } from "node:util";

/** What a sensitive value prints as anywhere it might be logged or sent. */
export const REDACTED = "[redacted]";

/**
 * A decrypted value (P1-13, D-033). The plaintext is reachable only through
 * `reveal()`; every other way of turning the object into text prints
 * `[redacted]`: `String()`, template literals and `+` (toPrimitive and
 * toString), `JSON.stringify`, which Sentry's and most loggers' serializers
 * use (toJSON), and `console.log` and `util.inspect` (inspect.custom). The
 * value sits in a private field, so `Object.keys`, spreading and
 * `structuredClone` don't see it either, and React refuses to pass the
 * object to a Client Component. An accidental log, error report or
 * analytics property is therefore safe; only a deliberate `reveal()` at the
 * point of use exposes the text.
 */
export class SensitiveValue {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
    Object.freeze(this);
  }

  /** The plaintext. Call it only where the value is used, never to log it. */
  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }

  [Symbol.toPrimitive](): string {
    return REDACTED;
  }

  [inspect.custom](): string {
    return REDACTED;
  }
}

/** The plaintext of a value given either wrapped or as a string. */
export function plaintextOf(value: string | SensitiveValue): string {
  return value instanceof SensitiveValue ? value.reveal() : value;
}
