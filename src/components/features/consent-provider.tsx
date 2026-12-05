"use client";

import {
  createContext,
  lazy,
  Suspense,
  useActionState,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

import type { ClientText } from "@/i18n/client-messages";
import type { ConsentActionState, ConsentState } from "@/lib/consent";

// The visitor's cookie choices on the page (P0-14, D-032): the cookie
// banner, the settings dialog and the footer's Cookie settings button share
// them through this context. The server reads the cookie and passes the
// choices in effect, so the banner is in the first HTML or not at all; the
// server action saves a new choice and returns the choices now in effect.

export type SaveConsentAction = (
  previous: ConsentActionState,
  form: FormData,
) => Promise<ConsentActionState>;

export type ConsentText = ClientText<"Consent">;

interface ConsentContextValue {
  /** The translated strings of the banner, the dialog and the button. */
  readonly text: ConsentText;
  readonly consent: ConsentState;
  readonly error: boolean;
  readonly pending: boolean;
  /** The action for the banner's and the dialog's forms. */
  readonly formAction: (form: FormData) => void;
  readonly openSettings: () => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function useConsent(): ConsentContextValue {
  const value = useContext(ConsentContext);
  if (value === null) {
    throw new Error("useConsent() needs a ConsentProvider around it.");
  }
  return value;
}

// The dialog's code loads the first time someone opens it, so pages don't
// carry it for the visitors who never do.
const CookieSettingsDialog = lazy(() =>
  import("./cookie-settings-dialog").then((module) => ({
    default: module.CookieSettingsDialog,
  })),
);

export function ConsentProvider({
  text,
  initial,
  action,
  children,
}: {
  /** The `Consent` messages, translated on the server. */
  readonly text: ConsentText;
  readonly initial: ConsentState;
  /** `saveConsent` from src/server/consent/actions.ts, passed in by the layout. */
  readonly action: SaveConsentAction;
  readonly children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {
    consent: initial,
    error: false,
  });
  // The state the page arrived with, which answers no submission.
  const [firstState] = useState(state);
  // The state when the settings dialog last opened, or null while closed.
  // A successful save returns a new state, which closes it; a refused one
  // keeps it open with the error.
  const [openedAt, setOpenedAt] = useState<ConsentActionState | null>(null);
  const settingsOpen = openedAt !== null && (openedAt === state || state.error);
  // Mounted on the first open and kept, so it can animate closed.
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const openSettings = useCallback(() => {
    setSettingsLoaded(true);
    setOpenedAt(state);
  }, [state]);

  // Said after each answer from the server.
  const announcement =
    state === firstState ? "" : state.error ? text.error : text.saved;

  const value: ConsentContextValue = {
    text,
    consent: state.consent,
    error: state.error,
    pending,
    formAction,
    openSettings,
  };

  return (
    <ConsentContext value={value}>
      {children}
      {settingsLoaded ? (
        <Suspense fallback={null}>
          <CookieSettingsDialog
            isOpen={settingsOpen}
            onOpenChange={(isOpen) => {
              if (!isOpen) setOpenedAt(null);
            }}
          />
        </Suspense>
      ) : null}
      {/* Announces a saved or refused choice; present from the start, so
          screen readers notice when its text changes. React Aria leaves an
          element marked as a live announcer readable while a dialog hides
          the rest of the page. */}
      <p role="status" data-live-announcer="true" className="sr-only">
        {announcement}
      </p>
    </ConsentContext>
  );
}
