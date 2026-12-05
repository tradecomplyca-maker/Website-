import { createNavigation } from "next-intl/navigation";

import { routing } from "./routing";

// Locale-aware versions of Next.js's navigation APIs (P0-13, D-031): they
// keep the current locale's prefix, so a link from /en-XA/sell to /library
// goes to /en-XA/library, and from /sell to /library. Internal links and
// redirects on pages under src/app/[locale] use these instead of next/link
// and next/navigation.
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
