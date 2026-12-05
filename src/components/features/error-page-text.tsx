"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { ClientText } from "@/i18n/client-messages";

// The error page's strings and home link for the page's locale (P0-14,
// D-032). src/app/[locale]/error.tsx is a client component that Next.js
// renders with only the error, so the frame (./site-shell.tsx) translates
// them on the server and hands them down here.

export interface ErrorPageText {
  readonly text: ClientText<"ErrorPage">;
  /** The home page in the page's locale. */
  readonly homeHref: string;
}

const ErrorPageTextContext = createContext<ErrorPageText | null>(null);

export function ErrorPageTextProvider({
  value,
  children,
}: {
  readonly value: ErrorPageText;
  readonly children: ReactNode;
}) {
  return <ErrorPageTextContext value={value}>{children}</ErrorPageTextContext>;
}

export function useErrorPageText(): ErrorPageText {
  const value = useContext(ErrorPageTextContext);
  if (value === null) {
    throw new Error("useErrorPageText() needs an ErrorPageTextProvider.");
  }
  return value;
}
