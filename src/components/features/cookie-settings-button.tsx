"use client";

import { Button } from "@/components/ui/button";

import { useConsent } from "./consent-provider";

// The footer's way back to the cookie choices (P0-14, D-032), on every page,
// so a visitor can change or withdraw a choice as easily as they made it.

export function CookieSettingsButton() {
  const { text, openSettings } = useConsent();
  return (
    <Button variant="secondary" onPress={openSettings}>
      {text.settingsButton}
    </Button>
  );
}
