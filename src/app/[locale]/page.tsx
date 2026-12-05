import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("HomePage");

  return (
    <main className="mx-auto max-w-content px-4 py-12">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
    </main>
  );
}
