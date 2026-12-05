import { getLocale, getTranslations } from "next-intl/server";

import { localePath } from "@/i18n/locale-path";

// What a 404 says (P0-14, D-032; docs/UI.md, "Error pages"): what happened,
// in plain words, and the way home. The search bar joins it with search
// (P6-02). Shared by the locale 404 page and the root one.

export async function NotFoundContent() {
  const [t, locale] = await Promise.all([
    getTranslations("NotFoundPage"),
    getLocale(),
  ]);
  return (
    <div className="mx-auto grid max-w-content justify-items-start gap-4 px-4 py-12">
      <h1 className="text-2xl font-semibold wrap-anywhere">{t("title")}</h1>
      <p className="max-w-prose">{t("text")}</p>
      {/* A plain link in text, underlined by the base style, like the
          Link primitive's inline variant. The root 404 page's client code
          is part of every page's scripts, and the primitive (React Aria's
          press handling) or Next.js's Link would put both over the script
          budget (D-032); going home is a full page load. */}
      <a href={localePath("/", locale)} className="wrap-anywhere">
        {t("home")}
      </a>
    </div>
  );
}

/** The 404 page's title, for its metadata. */
export async function notFoundTitle(): Promise<string> {
  return (await getTranslations("NotFoundPage"))("title");
}
