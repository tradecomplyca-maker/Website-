import { getLocale, getTranslations } from "next-intl/server";

import { localePath } from "@/i18n/locale-path";

import { HeaderSpace } from "./header-space";

// The site header (P0-14, D-032; docs/UI.md, "Header (every page)"): sticky
// at the top on the `header` layer, declared for the layout check. Today it
// holds the wordmark, a link home; the search bar, departments menu, Sell,
// cart and account menu join it with the tasks that build their pages
// (D-032 lists them), so it links to nothing that doesn't exist yet.

export async function SiteHeader() {
  const [t, locale] = await Promise.all([
    getTranslations("SiteHeader"),
    getLocale(),
  ]);
  return (
    <header
      data-layout="header"
      className="sticky top-0 z-header border-b border-border bg-canvas"
    >
      <HeaderSpace />
      <div className="mx-auto flex min-h-16 max-w-content items-center gap-4 px-4 py-2">
        {/* The home page in this locale (src/i18n/locale-path.ts). A
            wordmark, not a link in text, so it drops the underline. A plain
            link with a full page load: Next.js's Link would add about 3 KB
            of script to every page, over the script budget (D-032). */}
        <a
          href={localePath("/", locale)}
          className="inline-flex min-h-11 min-w-0 items-center rounded text-lg font-semibold text-fg no-underline wrap-anywhere"
        >
          {t("brand")}
        </a>
      </div>
    </header>
  );
}
