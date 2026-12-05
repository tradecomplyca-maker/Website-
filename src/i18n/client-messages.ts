import type { AppMessages } from "./messages";

// The messages client components show (D-031, D-032). Server Components
// translate on the server and pass these namespaces to the client
// components as props, so pages need neither next-intl's client provider
// nor its message formatter in the browser (about 11 KB of script, D-032),
// and each page carries only these strings. Because the strings are passed
// as written, these namespaces hold plain text only: no arguments, plurals,
// rich text tags or ICU escapes, which a unit test checks. A new client
// component adds its namespace here, or takes its strings from a Server
// Component's getTranslations().
export const CLIENT_NAMESPACES = [
  // The cookie banner and settings dialog (src/components/features).
  "Consent",
  // The footer's theme picker.
  "ThemePicker",
  // The error boundaries in src/app, which React requires to be client components.
  "ErrorPage",
] as const satisfies readonly (keyof AppMessages)[];

export type ClientNamespace = (typeof CLIENT_NAMESPACES)[number];

/** A client namespace's strings, by key. */
export type ClientText<N extends ClientNamespace> = AppMessages[N];

/** The client namespaces of a locale's messages. */
export function clientMessages(
  messages: AppMessages,
): Pick<AppMessages, ClientNamespace> {
  return {
    Consent: messages.Consent,
    ThemePicker: messages.ThemePicker,
    ErrorPage: messages.ErrorPage,
  };
}
