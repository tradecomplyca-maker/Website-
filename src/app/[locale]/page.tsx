import { getTranslations } from "next-intl/server";

// The page's content; the locale layout puts it in <main> between the
// header and the footer (P0-14).
export default async function HomePage() {
  const t = await getTranslations("HomePage");

  return (
    <div className="mx-auto max-w-content px-4 py-12">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
    </div>
  );
}
