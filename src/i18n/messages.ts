import { PSEUDO_LOCALE, pseudoLocalizeMessages } from "@/lib/pseudo-locale";

import type { AppLocale } from "./locales";
import en from "./messages/en.json";

// The messages for each locale (P0-13, D-031). English is the source; the
// pseudo-locale is made from it, so it never needs a file of its own and
// can't fall behind.

export type AppMessages = typeof en;

let pseudoMessages: AppMessages | undefined;

export function messagesFor(locale: AppLocale): AppMessages {
  if (locale === PSEUDO_LOCALE) {
    // Made once per server process, on the first pseudo-locale request.
    pseudoMessages ??= pseudoLocalizeMessages(en);
    return pseudoMessages;
  }
  return en;
}
