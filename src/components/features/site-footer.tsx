import { getMessages, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";

import { clientMessages } from "@/i18n/client-messages";
import { themeChoiceFor, THEME_COOKIE } from "@/lib/theme";
import { saveTheme } from "@/server/theme/actions";

import { CookieSettingsButton } from "./cookie-settings-button";
import { ThemePicker } from "./theme-picker";

// The site footer (P0-14, D-032): the theme picker and the way back to the
// cookie choices on every page. The legal pages, help, status page and the
// language and currency pickers join it with the tasks that make them
// (D-032 lists them), so it links to nothing that doesn't exist yet.

export async function SiteFooter() {
  const [t, messages] = await Promise.all([
    getTranslations("SiteFooter"),
    getMessages(),
  ]);
  const theme = themeChoiceFor((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex max-w-content flex-wrap items-end justify-between gap-6 px-4 py-8">
        <p className="min-w-0 font-semibold wrap-anywhere">{t("brand")}</p>
        <div className="flex min-w-0 flex-wrap items-end gap-4">
          <ThemePicker
            text={clientMessages(messages).ThemePicker}
            initial={theme}
            action={saveTheme}
          />
          <CookieSettingsButton />
        </div>
      </div>
    </footer>
  );
}
