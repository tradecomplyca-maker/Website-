"use client";

import { useCallback } from "react";

// Publishes the site header's height as `--header-space` on <html> (P0-14,
// D-029, D-032), the contract docs/UI.md sets for a sticky header: toasts
// on laptops sit below it, and focus moved with Tab or an in-page link
// scrolls out from under it (the scroll padding in src/styles/globals.css,
// WCAG 2.4.11). The header's height changes with its text (a longer
// translation, 200% zoom), so it is measured, not assumed. Renders an empty,
// hidden element inside the header and watches its parent.

export function HeaderSpace() {
  const measure = useCallback((marker: HTMLSpanElement | null) => {
    const header = marker?.parentElement;
    if (!header) return;
    const root = document.documentElement;
    const update = () =>
      root.style.setProperty(
        "--header-space",
        `${Math.ceil(header.getBoundingClientRect().height)}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--header-space");
    };
  }, []);
  return <span ref={measure} hidden />;
}
