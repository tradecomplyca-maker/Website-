"use client";

import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components/I18nProvider";

// React Aria's locale for the components in src/components/ui (D-027 to
// D-030): its own announcements and labels, number formatting (Slider,
// FileUpload) and the direction its keyboard and positioning follow come
// from the page's locale, not the browser's. A client file because React
// Aria's provider is a React context.
export function AriaI18nProvider({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  return <I18nProvider locale={locale}>{children}</I18nProvider>;
}
