import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type CSSProperties,
} from "react";

// Where floating content (Popover, DropdownMenu, Tooltip, and the lists of
// Select and Combobox) renders, and on which layer (P0-12c, D-029).
// Imported only by client components; it imports no React Aria itself, so
// it carries no "use client" directive.

/**
 * Inside a Dialog or Sheet: an element in the dialog's panel that floating
 * content renders into instead of the end of `<body>`. There it stays
 * inside the dialog for screen readers (the dialog hides everything else
 * on the page from them) and for focus, and shows on top of the dialog,
 * whose layer sits above the header and sticky bars. Null on the page.
 */
export const FloatingContainerContext = createContext<Element | null>(null);

/**
 * The inline style that puts floating content on the `dropdown` layer.
 * React Aria positions popovers and tooltips with an inline style that
 * includes `z-index: 100000`, outside our scale (docs/UI.md); only an
 * inline style of our own overrides it, so it reads the scale's token.
 */
export const FLOATING_LAYER_STYLE: CSSProperties = {
  zIndex: "var(--z-index-dropdown)",
};

/**
 * Where non-modal floating content (a Tooltip, a Combobox's list) renders:
 * in the open dialog, or at the end of `<body>`.
 */
export function useFloatingContainer(): Element | undefined {
  return useContext(FloatingContainerContext) ?? undefined;
}

/**
 * Where a modal popover (Popover, DropdownMenu, a Select's list) renders.
 * React Aria shows a modal popover above an invisible, full-screen
 * `position: fixed` element that catches clicks outside it, and gives that
 * element no way to add attributes. Inside a dialog it renders into the dialog's panel, which
 * declares `data-layout="dialog"`. On the page it renders into a container
 * of its own at the end of `<body>`, appended while the component is
 * mounted, which declares the same layer, as the layout check asks of every
 * fixed element (docs/UI.md, "How the layout check works"). The container
 * has no box (`display: contents`), so it changes nothing on screen and the
 * popover still positions itself against the page.
 *
 * Undefined on the server. The container joins the page when the
 * component mounts, so a popover can't start open.
 */
export function useModalPopoverContainer(): Element | undefined {
  const inDialog = useContext(FloatingContainerContext);
  // Made once, in the browser only; attached to the page below.
  const [own] = useState(() =>
    typeof document === "undefined" ? undefined : layerContainer(),
  );
  useLayoutEffect(() => {
    if (inDialog !== null || own === undefined) return;
    document.body.append(own);
    return () => own.remove();
  }, [inDialog, own]);
  return inDialog ?? own;
}

function layerContainer(): HTMLDivElement {
  const element = document.createElement("div");
  element.setAttribute("data-layout", "dialog");
  // A CSSOM property, not a style attribute, so the Content Security
  // Policy's style rules don't apply.
  element.style.display = "contents";
  return element;
}
