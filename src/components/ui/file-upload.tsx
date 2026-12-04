"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { DropItem } from "react-aria-components/ListBox";
import { DropZone } from "react-aria-components/DropZone";
import { FileTrigger } from "react-aria-components/FileTrigger";
import { useLocale } from "react-aria-components/I18nProvider";
import { Label } from "react-aria-components/Label";

import { cx } from "@/lib/class-names";
import {
  checkFiles,
  formatFileSize,
  type AcceptList,
  type FileRejectionReason,
} from "@/lib/file-checks";
import { requireText } from "@/lib/required-text";

import { Button } from "./button";
import {
  FIELD_ERROR_CLASSES,
  FIELD_LABEL_CLASSES,
  FOCUS_RING_CLASSES,
} from "./field-styles";
import {
  describedBy,
  FieldContext,
  FieldMessages,
  type FieldMessagesProps,
} from "./form-field";
import { IconButton } from "./icon-button";
import { CloseIcon, DangerIcon, UploadIcon } from "./icons";
import { ProgressBar } from "./progress-bar";

// Adding files, such as a listing's download (docs/UI.md; D-028): drop them
// on the zone, paste them into it, or choose them with the button, which
// opens the system's file picker from the keyboard as well as by tap or
// click. The type and size limits are shown before anyone picks a file,
// and a file of the wrong type, too big, or one too many is turned away at
// once with a message that names it.
//
// This component uploads nothing. It hands the accepted files to `onAdd`
// and shows the list the caller passes back in `files`, with each file's
// progress as the caller reports it. The upload itself (presigned multipart
// URLs into the R2 quarantine bucket) arrives with the storage task; the
// server and the scan workers check every file again, because the checks
// here only read the name and size the browser reports (src/lib/file-checks.ts).

/** A file in the list, as the caller tracks it. */
export interface UploadFile {
  /** Unique in the list; passed to `onRemove`. */
  readonly id: string;
  readonly name: string;
  /** In bytes. */
  readonly size: number;
  /** 0 to 100 while it uploads; leave out before it starts. */
  readonly progress?: number;
  /** The progress as text, such as "40%" or "Uploaded", translated by the caller. */
  readonly progressLabel?: string;
  /** Why this file failed, such as an upload error from the server. */
  readonly errorMessage?: string;
}

export interface FileRejectionInfo {
  readonly fileName: string;
  readonly reason: FileRejectionReason;
}

export interface FileUploadProps extends Omit<
  FieldMessagesProps,
  "validationMessages"
> {
  /** The visible label, above the zone, such as "Files". */
  readonly label: string;
  /** In the zone, such as "Drag files here, or". */
  readonly instructions: string;
  /** The button that opens the file picker, such as "Choose files". */
  readonly chooseLabel: string;
  /** Names the drop target for screen readers, such as "Drop or paste files". */
  readonly dropLabel: string;
  /** The limits in words, shown in the zone, such as "ZIP or TAR.GZ, up to 500 MB each". */
  readonly limits: string;
  /** The message for a file turned away, such as "notes.txt is not a ZIP or TAR.GZ file". */
  readonly rejectionMessage: (rejection: FileRejectionInfo) => string;
  /** Names the list of added files, such as "Added files". */
  readonly fileListLabel: string;
  /** Names a file's remove button, such as `(name) => \`Remove ${name}\``. */
  readonly removeLabel: (fileName: string) => string;
  /** MIME types (`application/zip`), wildcards (`image/*`) or extensions (`.tar.gz`); empty for any type. */
  readonly accept?: AcceptList;
  /** The largest file allowed, in bytes. */
  readonly maxFileSize: number;
  /** The most files allowed, counting those in `files`. */
  readonly maxFiles?: number;
  /** Default true. */
  readonly allowsMultiple?: boolean;
  /** The files added so far, with their progress. */
  readonly files: readonly UploadFile[];
  /** Receives the files that passed the checks, to upload and add to `files`. */
  readonly onAdd?: (files: File[]) => void;
  /** Called with a file's `id` when its remove button is pressed. */
  readonly onRemove?: (id: string) => void;
  readonly isDisabled?: boolean;
  /** Shows the files without the zone or remove buttons. */
  readonly isReadOnly?: boolean;
  /** Layout only, such as a margin. */
  readonly className?: string;
}

/**
 * The files in a drop, and the names of any folders, which can't be
 * uploaded and are turned away as the wrong type. Dropped text is ignored.
 */
async function readDrop(
  items: readonly DropItem[],
): Promise<{ files: File[]; folders: string[] }> {
  const files = await Promise.all(
    items.flatMap((item) => (item.kind === "file" ? [item.getFile()] : [])),
  );
  const folders = items.flatMap((item) =>
    item.kind === "directory" ? [item.name] : [],
  );
  return { files, folders };
}

function ErrorLine({ text }: { readonly text: string }) {
  return (
    <>
      {/* As tall as one line of text-sm, so the icon sits on the first line. */}
      <span className="flex h-5 shrink-0 items-center">
        <DangerIcon className="size-4" />
      </span>
      <span className="min-w-0">{text}</span>
    </>
  );
}

export function FileUpload({
  label,
  instructions,
  chooseLabel,
  dropLabel,
  limits,
  rejectionMessage,
  fileListLabel,
  removeLabel,
  accept = [],
  maxFileSize,
  maxFiles,
  allowsMultiple = true,
  files,
  onAdd,
  onRemove,
  description,
  errorMessage,
  isDisabled = false,
  isReadOnly = false,
  className,
}: FileUploadProps) {
  const { locale } = useLocale();
  const labelId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const limitsId = useId();
  const rejectionsId = useId();
  const chooseArea = useRef<HTMLDivElement>(null);
  const [rejections, setRejections] = useState<FileRejectionInfo[]>([]);
  // After a remove button takes its file away, focus goes to the button
  // that adds files, instead of being lost with the removed button.
  const focusChooseAfterRemove = useRef(false);

  useEffect(() => {
    if (!focusChooseAfterRemove.current) return;
    focusChooseAfterRemove.current = false;
    chooseArea.current?.querySelector("button")?.focus();
  }, [files]);

  const receive = (
    incoming: readonly File[],
    folders: readonly string[] = [],
  ) => {
    const { accepted, rejected } = checkFiles(incoming, {
      accept,
      maxFileSize,
      maxFiles,
      existingCount: files.length,
    });
    setRejections([
      ...folders.map((fileName) => ({ fileName, reason: "type" as const })),
      ...rejected.map(({ file, reason }) => ({ fileName: file.name, reason })),
    ]);
    if (accepted.length > 0) onAdd?.(accepted);
  };

  const describedIds = describedBy([
    description && descriptionId,
    errorMessage && errorId,
  ]);

  return (
    <FieldContext
      labelId={labelId}
      descriptionId={descriptionId}
      errorId={errorId}
      errorMessage={errorMessage}
    >
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={describedIds}
        data-invalid={errorMessage ? "true" : undefined}
        className={cx("grid min-w-0 gap-2", className)}
      >
        <Label className={FIELD_LABEL_CLASSES}>
          {requireText(label, "The FileUpload label")}
        </Label>

        {isReadOnly ? null : (
          <DropZone
            aria-label={requireText(dropLabel, "The FileUpload dropLabel")}
            isDisabled={isDisabled}
            onDrop={async (event) => {
              const { files: dropped, folders } = await readDrop(event.items);
              receive(dropped, folders);
            }}
            className={cx(
              // Disabled sits on a surface beside a disabled button; its
              // text keeps full contrast, because the limits still apply.
              "grid min-w-0 justify-items-center gap-3 rounded border border-dashed border-border-strong bg-canvas p-6 text-center text-fg transition-colors data-disabled:bg-surface data-drop-target:border-accent data-drop-target:bg-surface",
              errorMessage && "border-danger-fg",
              FOCUS_RING_CLASSES,
            )}
          >
            <UploadIcon className="size-6 text-fg-muted" />
            <p className="wrap-anywhere">
              {requireText(instructions, "The FileUpload instructions")}
            </p>
            <div ref={chooseArea}>
              <FileTrigger
                acceptedFileTypes={accept}
                allowsMultiple={allowsMultiple}
                onSelect={(list) => receive(Array.from(list ?? []))}
              >
                <Button
                  variant="secondary"
                  isDisabled={isDisabled}
                  aria-describedby={describedBy([
                    limitsId,
                    describedIds,
                    rejections.length > 0 && rejectionsId,
                  ])}
                >
                  {requireText(chooseLabel, "The FileUpload chooseLabel")}
                </Button>
              </FileTrigger>
            </div>
            <p id={limitsId} className="text-sm text-fg-muted wrap-anywhere">
              {requireText(limits, "The FileUpload limits")}
            </p>
          </DropZone>
        )}

        {/* Announced as soon as a file is turned away. */}
        <div role="alert" id={rejectionsId}>
          {rejections.length > 0 ? (
            <ul className="grid gap-1">
              {rejections.map((rejection, index) => (
                <li
                  key={`${rejection.fileName}-${index}`}
                  className={FIELD_ERROR_CLASSES}
                >
                  <ErrorLine
                    text={requireText(
                      rejectionMessage(rejection),
                      "A FileUpload rejection message",
                    )}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <FieldMessages description={description} errorMessage={errorMessage} />

        {files.length > 0 ? (
          <ul
            aria-label={requireText(
              fileListLabel,
              "The FileUpload fileListLabel",
            )}
            className="grid min-w-0 gap-2"
          >
            {files.map((file) => (
              <li
                key={file.id}
                className="flex min-w-0 items-start gap-3 rounded border border-border p-3"
              >
                <div className="grid min-w-0 flex-1 gap-1">
                  {file.progress === undefined ? (
                    <p className="font-medium wrap-anywhere">{file.name}</p>
                  ) : (
                    <ProgressBar
                      label={file.name}
                      value={file.progress}
                      valueLabel={file.progressLabel}
                    />
                  )}
                  <p className="text-sm text-fg-muted tabular-nums">
                    {formatFileSize(file.size, locale)}
                  </p>
                  {file.errorMessage ? (
                    <p className={FIELD_ERROR_CLASSES}>
                      <ErrorLine text={file.errorMessage} />
                    </p>
                  ) : null}
                </div>
                {onRemove && !isReadOnly ? (
                  <IconButton
                    variant="ghost"
                    size="sm"
                    isDisabled={isDisabled}
                    aria-label={removeLabel(file.name)}
                    icon={<CloseIcon />}
                    onPress={() => {
                      focusChooseAfterRemove.current = true;
                      onRemove(file.id);
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </FieldContext>
  );
}
