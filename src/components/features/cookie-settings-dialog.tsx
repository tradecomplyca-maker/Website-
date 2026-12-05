"use client";

import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { DangerIcon } from "@/components/ui/icons";
import { CONSENT_GRANTED } from "@/lib/consent";

import { useConsent } from "./consent-provider";

// The cookie settings dialog (P0-14, D-032), opened from the banner's
// Customize button or the footer's Cookie settings button. One checkbox per
// optional category, showing the choice in effect; necessary cookies are
// listed as always on. Saving sends the whole form to the consent server
// action, so an unticked box is a refusal. Loaded only when first opened
// (./consent-provider.tsx).

export function CookieSettingsDialog({
  isOpen,
  onOpenChange,
}: {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}) {
  const { text, consent, error, pending, formAction } = useConsent();
  const formId = useId();

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={text.settingsTitle}
      description={text.settingsDescription}
      closeLabel={text.close}
      actions={
        <Button
          type="submit"
          form={formId}
          loading={pending}
          loadingLabel={text.saving}
        >
          {text.save}
        </Button>
      }
    >
      <form id={formId} action={formAction} className="grid gap-4">
        {consent.source === "gpc" ? <p>{text.gpcNote}</p> : null}
        <Checkbox
          label={text.necessaryLabel}
          description={text.necessaryDescription}
          isSelected
          isReadOnly
        />
        <Checkbox
          // Remounted with each answer from the server, so it starts from
          // the choice now in effect.
          key={String(consent.choices.analytics)}
          name="analytics"
          value={CONSENT_GRANTED}
          label={text.analyticsLabel}
          description={text.analyticsDescription}
          defaultSelected={consent.choices.analytics}
        />
        {/* Announced by the provider's status region. */}
        {error ? (
          <p className="flex items-start gap-2 text-danger-fg">
            <DangerIcon className="mt-1 size-4" />
            <span className="min-w-0">{text.error}</span>
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
