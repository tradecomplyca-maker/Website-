import type { AppLocale } from "./locales";
import type { AppMessages } from "./messages";

// Types next-intl checks against (D-031): a translation key that isn't in
// en.json, or a locale the app doesn't know, fails the typecheck.
declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
    Messages: AppMessages;
  }
}
