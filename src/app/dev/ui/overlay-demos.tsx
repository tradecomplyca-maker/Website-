"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { ChevronDownIcon, PlusIcon } from "@/components/ui/icons";
import { Link } from "@/components/ui/link";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { ToastRegion } from "@/components/ui/toast";
import { ToastQueue, type ToastContent } from "@/components/ui/toast-queue";
import { Tooltip } from "@/components/ui/tooltip";

import {
  STRESS_NAMES,
  STRESS_TOKENS,
} from "../../../../tests/fixtures/stress-content";
import styles from "./gallery.module.css";

// The overlays (P0-12c) in the /dev/ui gallery: Dialog, Sheet, Popover,
// Tooltip, DropdownMenu and Toast, each behind the button that opens it,
// with stress content. A client file, because the demos pass functions
// (actions, menu handlers) to the components. Overlays render at the end of
// the page, in the page's theme; tests/dev-ui opens each one in both
// themes. Like the rest of the gallery, the text is not translated.

/** The gallery's toasts, shown by the one ToastRegion at the end of the page. */
const galleryToasts = new ToastQueue();

const SAMPLE_TOASTS: Record<"success" | "error" | "info", ToastContent> = {
  success: { tone: "success", title: "Listing submitted for review" },
  error: {
    tone: "error",
    title: "Payout failed",
    description: "Check your bank details, then try again.",
  },
  info: {
    tone: "info",
    title: "Scan started",
    description: "Results usually arrive within two minutes.",
  },
};

const CLOSE = "Close";

/** Paragraphs long enough to make a panel scroll on every screen. */
function LongText() {
  return (
    <>
      {Array.from({ length: 8 }, (_, index) => (
        <p key={index}>
          Section {index + 1}. The seller grants you a license to use this item
          in your own projects and in work for clients. You may not resell or
          share the files themselves. Source: {STRESS_TOKENS.url}
        </p>
      ))}
    </>
  );
}

export function DialogDemos() {
  return (
    <>
      <div className={styles.demo}>
        <p className={styles.label}>
          Dialog with actions, a link and a menu inside
        </p>
        <div className={styles.row} data-demo="dialog">
          <Dialog
            trigger={<Button variant="secondary">Rename listing</Button>}
            title="Rename listing"
            description="Buyers see the new name once you save."
            closeLabel={CLOSE}
            actions={(close) => (
              <>
                <Button variant="secondary" onPress={close}>
                  Cancel
                </Button>
                <Button
                  onPress={() => {
                    close();
                    galleryToasts.add({
                      tone: "success",
                      title: "Listing renamed",
                    });
                  }}
                >
                  Save name
                </Button>
              </>
            )}
          >
            <p>
              Names can be up to 60 characters. Read the{" "}
              <Link href="/">naming rules</Link> before you change it.
            </p>
            <div className={styles.row}>
              <DropdownMenu
                trigger={
                  <Button
                    variant="secondary"
                    icon={<ChevronDownIcon />}
                    iconPosition="end"
                  >
                    Suggestions
                  </Button>
                }
              >
                <DropdownMenuItem id="short">
                  Use the short name
                </DropdownMenuItem>
                <DropdownMenuItem id="seller">
                  Add the seller name
                </DropdownMenuItem>
              </DropdownMenu>
            </div>
          </Dialog>
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>
          Alert dialog: a click outside doesn&apos;t close it
        </p>
        <div className={styles.row} data-demo="alert-dialog">
          <Dialog
            role="alertdialog"
            trigger={<Button variant="destructive">Delete listing</Button>}
            title="Delete this listing?"
            description="Buyers who own it keep their downloads. This can't be undone."
            closeLabel={CLOSE}
            actions={(close) => (
              <>
                <Button variant="secondary" onPress={close}>
                  Keep listing
                </Button>
                <Button variant="destructive" onPress={close}>
                  Delete listing
                </Button>
              </>
            )}
          />
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>
          A 60-character title and long content that scrolls inside
        </p>
        <div className={styles.row} data-demo="long-dialog">
          <Dialog
            trigger={<Button variant="secondary">Read the license</Button>}
            title={STRESS_NAMES.unbroken}
            closeLabel={CLOSE}
            actions={(close) => <Button onPress={close}>Done</Button>}
          >
            <LongText />
          </Dialog>
        </div>
      </div>
    </>
  );
}

export function SheetDemos() {
  return (
    <>
      <div className={styles.demo}>
        <p className={styles.label}>
          Bottom sheet on phones and tablets, side drawer on laptops
        </p>
        <div className={styles.row} data-demo="sheet">
          <Sheet
            trigger={<Button variant="secondary">Filters</Button>}
            title="Filters"
            description="Narrow the results to what you can use."
            closeLabel={CLOSE}
            actions={(close) => (
              <>
                <Button variant="secondary" onPress={close}>
                  Clear filters
                </Button>
                <Button onPress={close}>Show results</Button>
              </>
            )}
          >
            <p>
              Price, license and risk level filters arrive with the search page.{" "}
              <Link href="/">How results are ranked</Link>
            </p>
          </Sheet>
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>
          A 60-character title and long content that scrolls inside
        </p>
        <div className={styles.row} data-demo="long-sheet">
          <Sheet
            trigger={<Button variant="secondary">Seller details</Button>}
            title={STRESS_NAMES.spaced}
            closeLabel={CLOSE}
          >
            <LongText />
          </Sheet>
        </div>
      </div>
    </>
  );
}

export function PopoverDemos() {
  return (
    <>
      <div className={styles.demo}>
        <p className={styles.label}>Beside its button, with a link</p>
        <div className={styles.row} data-demo="popover">
          <Popover
            trigger={<Button variant="secondary">What is medium risk?</Button>}
            title="Medium risk"
          >
            <p>
              The scan found something worth a look, such as network access.
              Read the findings before you install it.{" "}
              <Link href="/">How scans work</Link>
            </p>
          </Popover>
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>A 60-character title and a long URL</p>
        <div className={styles.row} data-demo="long-popover">
          <Popover
            trigger={<Button variant="secondary">Source</Button>}
            title={STRESS_NAMES.unbroken}
            placement="top"
          >
            <p>{STRESS_TOKENS.url}</p>
          </Popover>
        </div>
      </div>
    </>
  );
}

export function TooltipDemos() {
  return (
    <>
      <div className={styles.demo}>
        <p className={styles.label}>
          On keyboard focus at once, or after a mouse rests on the button
        </p>
        <div className={styles.row} data-demo="tooltip">
          <Tooltip text="Add to collection">
            <IconButton
              variant="secondary"
              aria-label="Add to collection"
              icon={<PlusIcon />}
            />
          </Tooltip>
          <Tooltip text="A signed link that works for 10 minutes">
            <Button variant="secondary">Download</Button>
          </Tooltip>
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>A 60-character hint wraps</p>
        <div className={styles.row} data-demo="long-tooltip">
          <Tooltip text={STRESS_NAMES.unbroken} placement="bottom">
            <Button variant="secondary">Seller</Button>
          </Tooltip>
        </div>
      </div>
    </>
  );
}

export function DropdownMenuDemos() {
  const [chosen, setChosen] = useState("none");
  return (
    <>
      <div className={styles.demo}>
        <p className={styles.label}>
          Arrow keys move, typing jumps, Enter chooses
        </p>
        <div className={styles.row} data-demo="menu">
          <DropdownMenu
            onAction={setChosen}
            trigger={
              <Button
                variant="secondary"
                icon={<ChevronDownIcon />}
                iconPosition="end"
              >
                Actions
              </Button>
            }
          >
            <DropdownMenuItem id="edit">Edit</DropdownMenuItem>
            <DropdownMenuItem id="duplicate">Duplicate</DropdownMenuItem>
            <DropdownMenuItem id="archive" isDisabled>
              Archive
            </DropdownMenuItem>
            <DropdownMenuItem id="delete" tone="danger">
              Delete listing
            </DropdownMenuItem>
          </DropdownMenu>
          <output data-chosen={chosen}>Chosen: {chosen}</output>
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>60-character items wrap</p>
        <div className={styles.row} data-demo="long-menu">
          <DropdownMenu
            placement="bottom end"
            trigger={<Button variant="secondary">Move to</Button>}
          >
            {Object.entries(STRESS_NAMES).map(([key, name]) => (
              <DropdownMenuItem key={key} id={key}>
                {name}
              </DropdownMenuItem>
            ))}
          </DropdownMenu>
        </div>
      </div>
    </>
  );
}

export function ToastDemos() {
  const saveDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    galleryToasts.add({ tone: "success", title: "Draft saved" });
  };
  return (
    <>
      <div className={styles.demo}>
        <p className={styles.label}>
          Success and info close after 6 seconds, errors stay; at most 3 show
        </p>
        <div className={styles.row} data-demo="toasts">
          <Button
            variant="secondary"
            onPress={() => galleryToasts.add(SAMPLE_TOASTS.success)}
          >
            Show success
          </Button>
          <Button
            variant="secondary"
            onPress={() => galleryToasts.add(SAMPLE_TOASTS.error)}
          >
            Show error
          </Button>
          <Button
            variant="secondary"
            onPress={() => galleryToasts.add(SAMPLE_TOASTS.info)}
          >
            Show info
          </Button>
          <Button
            variant="secondary"
            onPress={() =>
              galleryToasts.add({
                tone: "info",
                title: STRESS_NAMES.unbroken,
                description: STRESS_TOKENS.url,
              })
            }
          >
            Show a long toast
          </Button>
        </div>
      </div>
      <div className={styles.demo}>
        <p className={styles.label}>
          A form whose submit button toasts stay clear of
        </p>
        <form
          className={styles.row}
          data-demo="toast-form"
          onSubmit={saveDraft}
        >
          <Button type="submit">Save draft</Button>
        </form>
      </div>
    </>
  );
}

/** The one region that shows the gallery's toasts. */
export function GalleryToastRegion() {
  return (
    <ToastRegion
      queue={galleryToasts}
      label="Notifications"
      closeLabel="Dismiss"
    />
  );
}
