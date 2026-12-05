"use client";

import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";

import type { ErrorPageText } from "./error-page-text";

// What an error page says (P0-14, D-032; docs/UI.md, "Error pages"): that
// something went wrong, in plain words, with no details or stack trace,
// and two ways on: try again, or go home. Shared by the error boundaries in
// src/app, which load it only when an error happens, so pages don't carry
// it otherwise.

export function ErrorContent({
  text,
  homeHref,
  retry,
}: ErrorPageText & { readonly retry: () => void }) {
  return (
    <div className="mx-auto grid max-w-content justify-items-start gap-4 px-4 py-12">
      <h1 className="text-2xl font-semibold wrap-anywhere">{text.title}</h1>
      <p className="max-w-prose">{text.text}</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button onPress={retry}>{text.retry}</Button>
        <Link href={homeHref}>{text.home}</Link>
      </div>
    </div>
  );
}
