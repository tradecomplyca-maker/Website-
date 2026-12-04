// Error text for form fields (P0-12b, D-028). The browser checks a field's
// built-in constraints (required, a minimum length, an email address) and
// React Aria reports which one failed, with the browser's own message in
// the browser's language. Fields show the caller's translated message for
// that check instead, so every error reads in the page's language. Pure
// functions; the field components in src/components/ui use them.

/** The built-in checks a field can fail, in the order their messages are preferred. */
export const VALIDITY_KEYS = [
  "valueMissing",
  "typeMismatch",
  "patternMismatch",
  "tooShort",
  "tooLong",
  "rangeUnderflow",
  "rangeOverflow",
  "stepMismatch",
  "badInput",
] as const;
export type ValidityKey = (typeof VALIDITY_KEYS)[number];

/** A translated message per built-in check, such as `valueMissing: "Enter a name"`. */
export type ValidationMessages = Partial<Record<ValidityKey, string>>;

/** The shape React Aria reports a field's validation in (`ValidationResult`). */
export interface FieldValidation {
  readonly isInvalid: boolean;
  readonly validationErrors: readonly string[];
  readonly validationDetails: Readonly<
    Partial<Record<ValidityKey | "customError" | "valid", boolean>>
  >;
}

/** The constraints a field sets that the browser checks for it. */
export interface FieldConstraints {
  readonly isRequired?: boolean;
  readonly minLength?: number;
  readonly type?: string;
  readonly pattern?: string;
}

/**
 * The checks whose messages a field needs, given its constraints. A field
 * that sets one of these without its message would show the browser's
 * untranslated text, so the components refuse to render instead.
 */
export function requiredMessageKeys(
  constraints: FieldConstraints,
): ValidityKey[] {
  const keys: ValidityKey[] = [];
  if (constraints.isRequired) keys.push("valueMissing");
  if (constraints.type === "email" || constraints.type === "url") {
    keys.push("typeMismatch");
  }
  if (constraints.pattern !== undefined) keys.push("patternMismatch");
  if (constraints.minLength !== undefined && constraints.minLength > 0) {
    keys.push("tooShort");
  }
  return keys;
}

/**
 * Throws if a constraint has no message, naming the component and the
 * missing message, so the mistake shows in development and the tests.
 */
export function assertValidationMessages(
  constraints: FieldConstraints,
  messages: ValidationMessages | undefined,
  component: string,
): void {
  const missing = requiredMessageKeys(constraints).filter(
    (key) => (messages?.[key] ?? "").trim() === "",
  );
  if (missing.length > 0) {
    throw new Error(
      `The ${component} has no validation message for ${missing.join(", ")}. Pass the translated text in validationMessages.`,
    );
  }
}

/**
 * The text to show for an invalid field, or null for a valid one:
 * 1. `errorMessage`, an error the caller sets, such as one the server sent;
 * 2. errors from the field's `validate` function or the form's server
 *    errors, which are the caller's own translated strings;
 * 3. the caller's message for the first built-in check that failed;
 * 4. the browser's message, only if the caller has none for that check.
 */
export function fieldErrorText(
  validation: FieldValidation,
  errorMessage: string | undefined,
  messages: ValidationMessages | undefined,
): string | null {
  if (errorMessage !== undefined && errorMessage.trim() !== "") {
    return errorMessage;
  }
  if (!validation.isInvalid) return null;

  const details = validation.validationDetails;
  if (details.customError && validation.validationErrors.length > 0) {
    return validation.validationErrors.join(" ");
  }
  const failed = VALIDITY_KEYS.find((key) => details[key]);
  const message = failed === undefined ? undefined : messages?.[failed];
  if (message !== undefined && message.trim() !== "") return message;

  const browserText = validation.validationErrors.join(" ").trim();
  return browserText === "" ? null : browserText;
}
