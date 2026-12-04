import { ModalFrame, type ModalFrameProps } from "./dialog";

// A Sheet (docs/UI.md, D-029): the same modal frame as Dialog (focus moves
// in and stays in, Escape and a click outside close it, focus returns to
// the trigger, the page behind is locked and hidden from screen readers),
// shown as a bottom sheet on phones and tablets and as a side drawer at the
// inline start on laptops, such as the search filters or the phone menu.
// It only picks the panel and imports no React Aria itself, so it needs no
// "use client": the frame it renders is a client component.

export type SheetProps = ModalFrameProps;

export function Sheet(props: SheetProps) {
  return <ModalFrame {...props} panel="sheet" name="Sheet" />;
}
