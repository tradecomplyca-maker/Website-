import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import {
  contactLabel,
  readSecurityContacts,
} from "@/server/security/security-txt";

// The vulnerability disclosure policy (P11-07, D-037), linked from
// security.txt's Policy field. It follows CISA's vulnerability disclosure
// policy template, adapted to a marketplace: sellers' products and our
// providers' services are out of scope. The commitments in it (the
// authorization, the 3-day acknowledgement, no rewards) are for the owner to
// confirm in P0-04.

// The date the policy's text last changed: change it with the text.
const POLICY_UPDATED = "2026-12-05";

const GUIDELINES = [
  "reportEarly",
  "avoidHarm",
  "minimalExploit",
  "ownAccounts",
  "privateData",
  "waitForFix",
] as const;
const NOT_ALLOWED = [
  "denialOfService",
  "socialEngineering",
  "physical",
  "harmfulFiles",
  "spam",
] as const;
const OUT_OF_SCOPE = ["sellerProducts", "providers"] as const;
const RESPONSE = ["acknowledge", "updates", "credit", "noReward"] as const;

const LIST_CLASSES = "grid list-disc gap-2 ps-6";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DisclosurePolicy");
  return { title: t("title"), description: t("description") };
}

function Section({
  heading,
  children,
}: {
  readonly heading: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="grid gap-3">
      <h2 className="text-xl font-semibold">{heading}</h2>
      {children}
    </section>
  );
}

export default async function DisclosurePolicyPage() {
  const [t, format] = await Promise.all([
    getTranslations("DisclosurePolicy"),
    getFormatter(),
  ]);
  // The same contacts security.txt lists, read per request like the file.
  const contacts = readSecurityContacts(process.env.SECURITY_TXT_CONTACT);
  const updated = format.dateTime(new Date(`${POLICY_UPDATED}T00:00:00Z`), {
    dateStyle: "long",
  });

  return (
    <article className="mx-auto grid max-w-prose gap-8 px-4 py-12 wrap-break-word">
      <header className="grid gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-fg-muted">
          {t.rich("updated", {
            date: updated,
            time: (chunks) => <time dateTime={POLICY_UPDATED}>{chunks}</time>,
          })}
        </p>
        <p>{t("intro")}</p>
      </header>

      <Section heading={t("authorization.heading")}>
        <p>{t("authorization.text")}</p>
      </Section>

      <Section heading={t("guidelines.heading")}>
        <ul className={LIST_CLASSES}>
          {GUIDELINES.map((key) => (
            <li key={key}>{t(`guidelines.items.${key}`)}</li>
          ))}
        </ul>
      </Section>

      <Section heading={t("notAllowed.heading")}>
        <ul className={LIST_CLASSES}>
          {NOT_ALLOWED.map((key) => (
            <li key={key}>{t(`notAllowed.items.${key}`)}</li>
          ))}
        </ul>
      </Section>

      <Section heading={t("scope.heading")}>
        <p>{t("scope.inScope")}</p>
        <p>{t("scope.outOfScopeIntro")}</p>
        <ul className={LIST_CLASSES}>
          {OUT_OF_SCOPE.map((key) => (
            <li key={key}>{t(`scope.items.${key}`)}</li>
          ))}
        </ul>
        <p>{t("scope.harmfulListing")}</p>
        <p>{t("scope.unsure")}</p>
      </Section>

      <Section heading={t("reporting.heading")}>
        {contacts === null ? (
          <p>{t("reporting.unavailable")}</p>
        ) : (
          <>
            <p>{t("reporting.sendTo")}</p>
            <ul className={LIST_CLASSES}>
              {contacts.map((contact) => (
                <li key={contact.href}>
                  {/* An address, not text: translate="no" keeps browser
                      translation (and the pseudo-locale check) off it. */}
                  <a
                    href={contact.href}
                    translate="no"
                    className="wrap-anywhere"
                  >
                    {contactLabel(contact)}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
        <p>{t("reporting.include")}</p>
        <p>{t("reporting.anonymous")}</p>
      </Section>

      <Section heading={t("response.heading")}>
        <ul className={LIST_CLASSES}>
          {RESPONSE.map((key) => (
            <li key={key}>{t(`response.items.${key}`)}</li>
          ))}
        </ul>
        <p>{t("questions")}</p>
      </Section>
    </article>
  );
}
