// Classes the form controls share (P0-12b, D-028). Kept out of the
// "use client" component files so Server Components and tests can read
// them too, like ./button-styles.ts.

/** A field's label, above the control (docs/UI.md, Forms). */
export const FIELD_LABEL_CLASSES =
  "w-fit max-w-full text-sm font-medium text-fg wrap-anywhere";

/** Help text below the control. */
export const FIELD_HINT_CLASSES = "text-sm text-fg-muted wrap-anywhere";

/**
 * An error below the control: an icon and text, so color is never the
 * only cue. `danger-fg` is contrast-checked as text on the canvas and on a
 * surface (src/lib/design-tokens.ts).
 */
export const FIELD_ERROR_CLASSES =
  "flex min-w-0 items-start gap-2 text-sm text-danger-fg wrap-anywhere";

/**
 * A text box: Input, Textarea, the Select button and the Combobox input.
 * 16 px text, so phones don't zoom in on focus; at least 40 px tall, and
 * 44 px on touch screens. The edge is `border-strong`, a control edge
 * checked at 3:1; an invalid field's edge turns `danger-fg`, beside the
 * error text. Read-only fields sit on a surface (matched on the `readonly`
 * attribute, because CSS `:read-only` also matches every button); disabled
 * ones fade like a disabled Button. Focus shows the global focus ring (src/styles/globals.css).
 */
export const FIELD_CONTROL_CLASSES =
  "w-full min-w-0 min-h-10 rounded border border-border-strong bg-canvas px-3 py-2 text-base text-fg transition-colors pointer-coarse:min-h-11 data-hovered:border-fg-muted data-invalid:border-danger-fg group-data-invalid:border-danger-fg [&[readonly]]:bg-surface disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50";

/**
 * The ring for a control whose focusable element is hidden, such as the
 * native checkbox inside a Checkbox: the visible part draws it when React
 * Aria marks keyboard focus with `data-focus-visible`.
 */
export const FOCUS_RING_CLASSES =
  "data-focus-visible:outline-2 data-focus-visible:outline-solid data-focus-visible:outline-offset-2 data-focus-visible:outline-focus";

/** The list that opens below a Select or Combobox: an elevated layer with a border and its own background. */
export const LIST_POPOVER_CLASSES =
  "w-(--trigger-width) max-w-[calc(100vw-2rem)] overflow-auto rounded border border-border bg-canvas p-1 shadow-md";

/**
 * One option in that list. The option under the keyboard or the mouse
 * (`data-focused`, which also covers the Combobox's virtual focus) gets a
 * tint and the focus ring inside its edge; the chosen one shows a check
 * mark, so neither relies on color alone.
 */
export const LIST_OPTION_CLASSES =
  "flex min-h-10 cursor-default items-start gap-2 rounded px-3 py-2 text-base text-fg pointer-coarse:min-h-11 data-focused:bg-surface data-focused:outline-2 data-focused:outline-solid data-focused:-outline-offset-2 data-focused:outline-focus data-selected:font-medium data-disabled:cursor-not-allowed data-disabled:opacity-50";
