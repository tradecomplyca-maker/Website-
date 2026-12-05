import { createNavigation } from "next-intl/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CLIENT_NAMESPACES, clientMessages } from "@/i18n/client-messages";
import { localePath } from "@/i18n/locale-path";
import { type AppLocale, routedLocales } from "@/i18n/locales";
import { messagesFor } from "@/i18n/messages";
import en from "@/i18n/messages/en.json";
import { buildRouting } from "@/i18n/routing";
import { reportCaughtError } from "@/lib/report-caught-error";

// Helpers behind the site's shell (P0-14, D-032).

describe("localePath", () => {
  // next-intl's own answer, for a build that serves the pseudo-locale too.
  const { getPathname } = createNavigation(buildRouting(true));
  const hrefs = ["/", "/sell", "/l/agent-kit", "/search?q=mcp"] as const;

  it.each(routedLocales(true))(
    "matches getPathname() in %s",
    (locale: AppLocale) => {
      for (const href of hrefs) {
        expect(localePath(href, locale)).toBe(getPathname({ href, locale }));
      }
    },
  );

  it("has no prefix in English and one in the pseudo-locale", () => {
    expect(localePath("/", "en")).toBe("/");
    expect(localePath("/sell", "en")).toBe("/sell");
    expect(localePath("/", "en-XA")).toBe("/en-XA");
    expect(localePath("/sell", "en-XA")).toBe("/en-XA/sell");
  });
});

describe("client messages", () => {
  it("holds exactly the client namespaces", () => {
    expect(Object.keys(clientMessages(en)).sort()).toEqual(
      [...CLIENT_NAMESPACES].sort(),
    );
  });

  // Client components show these strings as written, without next-intl's
  // formatter, so a placeholder, a plural, a rich text tag or an ICU escape
  // would show up as raw syntax.
  it.each(routedLocales(true))("are plain text in %s", (locale: AppLocale) => {
    const messages = clientMessages(messagesFor(locale));
    for (const [namespace, strings] of Object.entries(messages)) {
      for (const [key, text] of Object.entries(strings)) {
        expect(text, `${namespace}.${key}`).not.toMatch(/[{}<>]|''/);
        expect(text.trim(), `${namespace}.${key}`).not.toBe("");
      }
    }
  });
});

describe("reportCaughtError", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubWindow() {
    const reportError = vi.fn<(error: unknown) => void>();
    vi.stubGlobal("window", { reportError });
    return reportError;
  }

  it("hands a browser error to the monitoring loader", () => {
    const reportError = stubWindow();
    const error = new Error("render failed");
    reportCaughtError(error);
    expect(reportError).toHaveBeenCalledWith(error);
  });

  it("hands on a thrown value that isn't an Error", () => {
    const reportError = stubWindow();
    reportCaughtError("boom");
    expect(reportError).toHaveBeenCalledWith("boom");
  });

  it("skips a Server Component error, which the server already reported", () => {
    const reportError = stubWindow();
    reportCaughtError(Object.assign(new Error("redacted"), { digest: "123" }));
    expect(reportError).not.toHaveBeenCalled();
  });
});
