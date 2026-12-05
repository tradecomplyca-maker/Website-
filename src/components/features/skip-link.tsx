import { getTranslations } from "next-intl/server";

// The first stop for keyboard users (P0-14, D-032; WCAG 2.4.1): hidden
// until focused, then shown at the top of the page, and it moves focus past
// the cookie banner and the header to the page's main content.

export const MAIN_CONTENT_ID = "main-content";

export async function SkipLink() {
  const t = await getTranslations("SiteHeader");
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:m-2 focus:inline-block focus:rounded focus:bg-canvas focus:p-2"
    >
      {t("skipToContent")}
    </a>
  );
}
