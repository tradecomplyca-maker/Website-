import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";

import { messagesFor } from "./messages";
import { routing } from "./routing";

// next-intl's per-request settings for Server Components (P0-13, D-031);
// next.config.ts points the next-intl plugin here.

export default getRequestConfig(async ({ requestLocale }) => {
  // The locale src/proxy.ts resolved from the address. Requests outside the
  // locale routes, such as /dev/ui or a 404 under /api, have none and get
  // English. src/app/[locale]/layout.tsx answers 404 for an unknown locale.
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: messagesFor(locale),
    // Dates are stored in UTC; until a user's own time zone is known (an
    // account setting), server and browser format them in UTC alike, so the
    // two renders never differ.
    timeZone: "UTC",
  };
});
