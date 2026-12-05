// The default locale on its own (D-031, D-032), for code that needs only
// it: src/app/global-error.tsx, which every page loads, would otherwise
// bring in the locale list and the pseudo-locale with it.

/** English is the default, served without a prefix: `/` and `/sell`. */
export const DEFAULT_LOCALE = "en";
