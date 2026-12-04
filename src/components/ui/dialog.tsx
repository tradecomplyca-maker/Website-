"use client";

import {
  useCallback,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  Dialog as AriaDialog,
  DialogTrigger as AriaDialogTrigger,
  Heading,
} from "react-aria-components/Dialog";
import { Modal, ModalOverlay } from "react-aria-components/Modal";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { IconButton } from "./icon-button";
import { CloseIcon } from "./icons";
import { FloatingContainerContext } from "./overlay-layer";

// Dialogs (docs/UI.md, D-029). React Aria's Modal moves focus into the
// dialog when it opens, keeps Tab inside it, closes it on Escape, hides the
// page from screen readers, locks the page's scrolling without moving it,
// and returns focus to the button that opened it. The dimmed backdrop takes
// the `overlay` layer and the panel the `dialog` layer, both above the
// header and sticky bars; both declare `data-layout="dialog"` for the
// layout check. Popovers, menus and tooltips inside it render in the panel.
// Sheet (./sheet.tsx) is the same frame with another panel.

export const DIALOG_ROLES = ["dialog", "alertdialog"] as const;
export type DialogRole = (typeof DIALOG_ROLES)[number];

/**
 * Where the panel sits. The `--toast-space-*` variables are the band the
 * toasts cover (./toast.tsx), so an open dialog stays clear of them and a
 * toast never covers its buttons; they are unset while no toast shows.
 *
 * `dialog`: a full-screen sheet on phones and a centered box of at most
 * 512 px from `sm`, in the middle of the space the toasts leave.
 *
 * `sheet`: a bottom sheet on phones and tablets, as tall as its content
 * and at most the screen less 48 px; a side drawer of at most 384 px at the
 * inline start from `lg`, where toasts show at the top inline end, beside
 * it (src/styles/globals.css, the overlay widths).
 */
export const MODAL_PANEL_CLASSES = {
  dialog:
    "inset-x-0 top-[var(--toast-space-block-start,0px)] bottom-[var(--toast-space-block-end,0px)] sm:inset-x-4 sm:top-[calc(var(--toast-space-block-start,0px)+var(--spacing)*4)] sm:bottom-[calc(var(--toast-space-block-end,0px)+var(--spacing)*4)] sm:m-auto sm:h-fit sm:max-h-[calc(100%-var(--toast-space-block-start,0px)-var(--toast-space-block-end,0px)-var(--spacing)*8)] sm:max-w-dialog sm:rounded sm:border",
  sheet:
    "inset-x-0 top-[calc(var(--toast-space-block-start,0px)+var(--spacing)*12)] bottom-[var(--toast-space-block-end,0px)] mt-auto h-fit max-h-[calc(100%-var(--toast-space-block-start,0px)-var(--toast-space-block-end,0px)-var(--spacing)*12)] rounded-ss rounded-se border-t lg:inset-y-0 lg:start-0 lg:end-auto lg:mt-0 lg:h-auto lg:max-h-none lg:w-full lg:max-w-sheet lg:rounded-none lg:border-t-0 lg:border-e",
} as const;
export type ModalPanel = keyof typeof MODAL_PANEL_CLASSES;

export interface ModalFrameProps {
  /**
   * The button that opens it, such as a Button or IconButton (React Aria
   * presses it and returns focus to it on close). Leave it out to open the
   * dialog yourself with `isOpen`; focus then returns to whatever had it.
   */
  readonly trigger?: ReactElement;
  /** Controlled open state; leave out to let the trigger open and close it. */
  readonly isOpen?: boolean;
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (isOpen: boolean) => void;
  /** The visible heading, which also names the dialog for screen readers. */
  readonly title: string;
  /** One short sentence under the heading, read with the name when it opens. */
  readonly description?: string;
  /** Names the close button in the corner, such as "Close". */
  readonly closeLabel: string;
  /** The content. It scrolls inside the panel when it doesn't fit. */
  readonly children?: ReactNode;
  /**
   * The buttons at the bottom, primary last. A function gets `close`, for a
   * Cancel button or for closing after an action succeeds.
   */
  readonly actions?: ReactNode | ((close: () => void) => ReactNode);
}

interface ModalFrameInternalProps extends ModalFrameProps {
  readonly panel: ModalPanel;
  /** `alertdialog` asks for a decision; a click outside doesn't close it. */
  readonly role?: DialogRole;
  /** Which component this is, for the error an empty string throws. */
  readonly name: string;
}

/**
 * The scrolling middle of the panel. When its content doesn't fit, it joins
 * the Tab order, so keyboard users can scroll it with the arrow keys even if
 * it holds only text (WCAG 2.1.1), and is named by the dialog's heading.
 */
function ScrollingBody({
  labelledBy,
  children,
}: {
  readonly labelledBy: string;
  readonly children: ReactNode;
}) {
  const [scrolls, setScrolls] = useState(false);
  const measure = useCallback((body: HTMLDivElement | null) => {
    if (body === null) return;
    const update = () => setScrolls(body.scrollHeight > body.clientHeight + 1);
    const observer = new ResizeObserver(update);
    observer.observe(body);
    if (body.firstElementChild) observer.observe(body.firstElementChild);
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={measure}
      role={scrolls ? "group" : undefined}
      aria-labelledby={scrolls ? labelledBy : undefined}
      tabIndex={scrolls ? 0 : undefined}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div className="grid gap-4 p-4 wrap-anywhere">{children}</div>
    </div>
  );
}

/** The frame Dialog and Sheet share: backdrop, panel, heading, close button, body and actions. */
export function ModalFrame({
  trigger,
  isOpen,
  defaultOpen,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  actions,
  panel,
  role = "dialog",
  name,
}: ModalFrameInternalProps) {
  // Checked while closed too, so an empty string fails on the first render.
  if (role === "alertdialog" && description === undefined) {
    throw new Error(
      `An alert ${name} needs a description: the question it asks, which screen readers read when it opens.`,
    );
  }
  const heading = requireText(title, `The ${name} title`);
  requireText(closeLabel, `The ${name} closeLabel`);
  if (description !== undefined) {
    requireText(description, `The ${name} description`);
  }
  const titleId = useId();
  const descriptionId = useId();
  // Popovers, menus and tooltips inside the dialog render into this
  // element in the panel (./overlay-layer.ts).
  const [floatingContainer, setFloatingContainer] = useState<Element | null>(
    null,
  );
  const openState = { isOpen, defaultOpen, onOpenChange };

  const overlay = (
    <ModalOverlay
      {...(trigger ? {} : openState)}
      isDismissable={role === "dialog"}
      // No box of its own: the backdrop and the panel below are each fixed
      // to the screen on their own layer of the z-index scale.
      className="contents"
    >
      <div
        aria-hidden="true"
        data-layout="dialog"
        className="fixed inset-0 z-overlay bg-backdrop/60 transition-opacity duration-normal in-data-entering:opacity-0 in-data-exiting:opacity-0"
      />
      <Modal
        data-layout="dialog"
        className={cx(
          "fixed z-dialog flex border-border bg-canvas text-fg shadow-md transition-opacity duration-normal data-entering:opacity-0 data-exiting:opacity-0",
          MODAL_PANEL_CLASSES[panel],
        )}
      >
        <AriaDialog
          role={role}
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          // Focus lands on the dialog itself when it opens, so screen
          // readers read its name first; the panel shows that it is open.
          className="flex min-h-0 w-full flex-col outline-none"
        >
          {({ close }) => (
            <FloatingContainerContext value={floatingContainer}>
              <div className="flex items-start gap-3 border-b border-border p-4 pt-[max(var(--spacing)*4,env(safe-area-inset-top))]">
                <Heading
                  level={2}
                  slot="title"
                  id={titleId}
                  className="min-w-0 flex-1 self-center text-lg font-semibold wrap-anywhere"
                >
                  {heading}
                </Heading>
                <IconButton
                  slot="close"
                  size="sm"
                  aria-label={closeLabel}
                  icon={<CloseIcon />}
                />
              </div>
              <ScrollingBody labelledBy={titleId}>
                {description ? (
                  <p id={descriptionId} className="text-fg-muted">
                    {description}
                  </p>
                ) : null}
                {children}
              </ScrollingBody>
              {actions ? (
                <div className="flex flex-wrap justify-end gap-3 border-t border-border p-4 pb-[max(var(--spacing)*4,env(safe-area-inset-bottom))]">
                  {typeof actions === "function" ? actions(close) : actions}
                </div>
              ) : null}
            </FloatingContainerContext>
          )}
        </AriaDialog>
        <div ref={setFloatingContainer} className="contents" />
      </Modal>
    </ModalOverlay>
  );

  if (!trigger) return overlay;
  return (
    <AriaDialogTrigger {...openState}>
      {trigger}
      {overlay}
    </AriaDialogTrigger>
  );
}

export interface DialogProps extends ModalFrameProps {
  /**
   * Default `dialog`. Use `alertdialog` for a question the user must answer,
   * such as confirming a deletion: a click outside doesn't close it, only
   * its buttons, the close button and Escape do.
   */
  readonly role?: DialogRole;
}

/**
 * A modal dialog: full screen on phones, a centered box from `sm`. The
 * heading names it; `closeLabel` names the close button that always shows
 * in the corner; long content scrolls inside it.
 */
export function Dialog({ role = "dialog", ...props }: DialogProps) {
  return <ModalFrame {...props} role={role} panel="dialog" name="Dialog" />;
}
