import { test, type Page } from "@playwright/test";

import {
  findLayoutIssues,
  formatLayoutReport,
  isLayerKind,
  LAYER_KINDS,
  LAYOUT_ATTRIBUTE,
  SCROLLER,
  type Box,
  type LayoutIssue,
  type LayoutSnapshot,
  type MeasuredContainer,
  type MeasuredContent,
  type MeasuredLayer,
  type OverflowMode,
} from "./layout-geometry";

// The layout-safety check (P0-18, D-026). Every page test calls
// expectLayoutSafe() once the page has loaded. It measures the page in the
// browser, at the start and at the end of the page, and
// ./layout-geometry.ts decides which of the rules in docs/UI.md ("How the
// layout check works") the page breaks.

interface MeasureOptions {
  readonly attribute: string;
  readonly layerKinds: readonly string[];
  readonly scroller: string;
}

const MEASURE_OPTIONS: MeasureOptions = {
  attribute: LAYOUT_ATTRIBUTE,
  layerKinds: LAYER_KINDS,
  scroller: SCROLLER,
};

/** What the browser reports; the layer kinds are checked in Node. */
type Measured = Omit<LayoutSnapshot, "deviceWidth" | "layers"> & {
  readonly layers: readonly (Omit<MeasuredLayer, "kind"> & { kind: string })[];
};

/**
 * Runs in the page, so it must be self-contained: Playwright sends its
 * source to the browser, where nothing outside this function exists.
 */
async function measureLayout(options: MeasureOptions): Promise<Measured> {
  // Measure the settled layout: fonts loaded, and transitions finished.
  // With reduced motion, the global stylesheet turns every change into a
  // 0.01 ms transition, so a style set just before the check still shows
  // its old value until the next frame. Endless animations are not waited
  // for, and nothing is waited for longer than a second.
  await document.fonts.ready;
  const ending = document.getAnimations().filter((animation) => {
    const end = animation.effect?.getComputedTiming().endTime;
    return typeof end === "number" && Number.isFinite(end);
  });
  await Promise.race([
    Promise.all(
      ending.map((animation) => animation.finished.catch(() => null)),
    ),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  await new Promise((resolve) => requestAnimationFrame(resolve));

  const root = document.documentElement;
  const body = document.body;
  const toBox = (rect: DOMRect): Box => ({
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
  });
  const clipTo = (box: Box, clip: Box | null): Box =>
    clip === null
      ? box
      : {
          left: Math.max(box.left, clip.left),
          top: Math.max(box.top, clip.top),
          right: Math.min(box.right, clip.right),
          bottom: Math.min(box.bottom, clip.bottom),
        };
  // 1 px or less across: nothing shows, as with visually hidden (sr-only)
  // text.
  const showsSomething = (box: Box) =>
    box.right - box.left > 1 && box.bottom - box.top > 1;

  const layerSelector = options.layerKinds
    .map((kind) => `[${options.attribute}~="${kind}"]`)
    .join(",");
  const scrollerSelector = `[${options.attribute}~="${options.scroller}"]`;
  const layerKindOf = (element: Element) =>
    (element.getAttribute(options.attribute) ?? "")
      .split(/\s+/)
      .find((token) => options.layerKinds.includes(token));

  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (element: Element): CSSStyleDeclaration => {
    let style = styles.get(element);
    if (style === undefined) {
      style = getComputedStyle(element);
      styles.set(element, style);
    }
    return style;
  };

  const describe = (element: Element): string => {
    const tag = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : "";
    const layout = element.getAttribute(options.attribute);
    const declared = layout ? `[${options.attribute}="${layout}"]` : "";
    const classes =
      typeof element.className === "string"
        ? element.className
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 3)
            .map((name) => `.${name}`)
            .join("")
        : "";
    const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
    const snippet = text
      ? ` "${text.length > 40 ? `${text.slice(0, 39)}…` : text}"`
      : "";
    return `<${tag}${id}${declared}${classes}>${snippet}`;
  };

  // Rendered elements in the body; nothing inside these is laid out.
  const elements = [body, ...body.querySelectorAll("*")].filter(
    (element) =>
      !element.closest("script, style, template, noscript") &&
      element.checkVisibility({ visibilityProperty: true }),
  );
  // Ids in document order; a box that holds content gets one when it is
  // first measured, even if it is hidden itself (visibility: hidden).
  const ids = new Map<Element, number>();
  const idOf = (element: Element): number => {
    let id = ids.get(element);
    if (id === undefined) {
      id = ids.size;
      ids.set(element, id);
    }
    return id;
  };
  elements.forEach(idOf);

  const isSet = (value: string) => value !== "" && value !== "none";
  // Moved by a transform (Tailwind's translate, scale and rotate utilities
  // set the properties of the same names).
  const moved = (style: CSSStyleDeclaration) =>
    isSet(style.transform) ||
    isSet(style.translate) ||
    isSet(style.scale) ||
    isSet(style.rotate);
  // Whether an element is the containing block of absolutely positioned
  // descendants, or with `fixed`, of fixed ones too.
  const holdsPositioned = (style: CSSStyleDeclaration, fixed: boolean) =>
    (!fixed && style.position !== "static") ||
    moved(style) ||
    isSet(style.perspective) ||
    isSet(style.filter) ||
    isSet(style.backdropFilter) ||
    /\b(paint|layout|strict|content)\b/.test(style.contain) ||
    /\b(transform|translate|scale|rotate|perspective|filter)\b/.test(
      style.willChange,
    ) ||
    !["", "normal"].includes(style.getPropertyValue("container-type"));
  /**
   * The element an element's box sits in: its parent, or for an absolutely
   * positioned or fixed box, its containing block (null: the page or the
   * screen).
   */
  const placedIn = (element: Element): Element | null => {
    const { position } = styleOf(element);
    if (position !== "absolute" && position !== "fixed") {
      return element.parentElement;
    }
    for (
      let ancestor = element.parentElement;
      ancestor !== null && ancestor !== root;
      ancestor = ancestor.parentElement
    ) {
      if (holdsPositioned(styleOf(ancestor), position === "fixed")) {
        return ancestor;
      }
    }
    return null;
  };

  // The area an element's content can show in: the intersection of the
  // element (when it clips) and every box it sits in whose overflow is not
  // visible. The root and the body don't count, so `overflow-x: hidden` on
  // them can't hide a page that is too wide. Absolutely positioned and fixed
  // boxes escape the clipping of everything between them and their
  // containing block. `hiddenBy` counts only boxes that hide overflow
  // (`hidden` or `clip`), not ones the reader can scroll: content past the
  // screen inside a scroll box must be declared a scroller instead.
  type ClipKind = "shown" | "hiddenBy";
  const clipsFor: Record<ClipKind, (style: CSSStyleDeclaration) => boolean> = {
    shown: (style) =>
      style.overflowX !== "visible" || style.overflowY !== "visible",
    hiddenBy: (style) =>
      [style.overflowX, style.overflowY].some(
        (value) => value === "hidden" || value === "clip",
      ),
  };
  let clipCaches = new Map<ClipKind, Map<Element, Box | null>>();
  const clipOf = (
    element: Element | null,
    kind: ClipKind = "shown",
  ): Box | null => {
    if (element === null || element === root || element === body) return null;
    let cache = clipCaches.get(kind);
    if (cache === undefined) {
      cache = new Map();
      clipCaches.set(kind, cache);
    }
    const cached = cache.get(element);
    if (cached !== undefined) return cached;
    const inherited = clipOf(placedIn(element), kind);
    const clip = clipsFor[kind](styleOf(element))
      ? clipTo(toBox(element.getBoundingClientRect()), inherited)
      : inherited;
    cache.set(element, clip);
    return clip;
  };
  /** The area an element's own box can show in. */
  const clipFor = (element: Element, kind: ClipKind = "shown") =>
    clipOf(placedIn(element), kind);

  const ownTextNodes = (element: Element): Text[] =>
    [...element.childNodes].filter(
      (node): node is Text => node instanceof Text && /\S/.test(node.data),
    );
  // Spaces that `pre-wrap` keeps at a line break hang past the end of the
  // line without showing, so such text is measured word by word.
  const keepsSpaces = (style: CSSStyleDeclaration) => {
    const collapse = style.getPropertyValue("white-space-collapse");
    return collapse
      ? ["preserve", "preserve-spaces", "break-spaces"].includes(collapse)
      : ["pre", "pre-wrap", "break-spaces"].includes(style.whiteSpace);
  };
  const textRects = (node: Text): Box[] => {
    const range = document.createRange();
    const parent = node.parentElement;
    if (parent === null || !keepsSpaces(styleOf(parent))) {
      range.selectNodeContents(node);
      return [...range.getClientRects()].map(toBox);
    }
    const rects: Box[] = [];
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      rects.push(...[...range.getClientRects()].map(toBox));
    }
    return rects;
  };

  const originalTop = window.scrollY;
  const scrollTo = (top: number) =>
    window.scrollTo({ left: 0, top, behavior: "instant" });

  // ---- At the start of the page -------------------------------------------
  scrollTo(0);
  const viewportWidth = root.clientWidth;
  const viewportHeight = root.clientHeight;
  // Where the layout width starts. Not always 0: a phone widens its viewport
  // to show a right-to-left page that overflows to the left, and the page
  // then starts that far in.
  const viewportLeft = root.getBoundingClientRect().left;
  const viewportRight = viewportLeft + viewportWidth;

  // Elements reaching past either side of the screen, outside intentional
  // scrollers. What a box that hides overflow cuts off doesn't count (a
  // truncated name), and neither does an element it hides completely.
  const measuredElements = elements.flatMap((element) => {
    const parent = element.parentElement;
    if (element === body || parent?.closest(scrollerSelector)) return [];
    const box = clipTo(
      toBox(element.getBoundingClientRect()),
      clipFor(element, "hiddenBy"),
    );
    if (box.left >= viewportLeft && box.right <= viewportRight) return [];
    if (!showsSomething(clipTo(box, clipFor(element)))) return [];
    return [
      {
        id: idOf(element),
        parentId: parent === null ? null : (ids.get(parent) ?? null),
        label: describe(element),
        box,
      },
    ];
  });

  // ---- Content and the boxes that hold it ---------------------------------
  const isBox = (element: Element) => {
    const { display } = styleOf(element);
    return display !== "inline" && display !== "contents";
  };
  const overflowMode = (value: string): OverflowMode =>
    value === "visible"
      ? "visible"
      : value === "hidden" || value === "clip"
        ? "clip"
        : "scroll";
  const containers = new Map<Element, MeasuredContainer>();
  /** The box at or above an element that content must fit in, by id. */
  const containerOf = (start: Element | null): number | null => {
    let element = start;
    while (element !== null && element !== body && element !== root) {
      if (isBox(element)) break;
      element = element.parentElement;
    }
    if (element === null || element === body || element === root) return null;
    if (!containers.has(element)) {
      const style = styleOf(element);
      const rect = element.getBoundingClientRect();
      const border = (side: string) =>
        Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0;
      const positioned =
        style.position === "absolute" || style.position === "fixed";
      const lineClamp =
        style.getPropertyValue("-webkit-line-clamp") ||
        style.getPropertyValue("line-clamp");
      const next = containerOf(
        positioned ? placedIn(element) : element.parentElement,
      );
      containers.set(element, {
        id: idOf(element),
        label: describe(element),
        box: {
          left: rect.left + border("left"),
          top: rect.top + border("top"),
          right: rect.right - border("right"),
          bottom: rect.bottom - border("bottom"),
        },
        overflow: {
          x: element.matches(scrollerSelector)
            ? "scroll"
            : overflowMode(style.overflowX),
          y: overflowMode(style.overflowY),
        },
        truncates: {
          x: !["", "clip"].includes(style.textOverflow),
          y: lineClamp !== "" && lineClamp !== "none",
        },
        placement: moved(style)
          ? "transformed"
          : positioned
            ? "positioned"
            : "flow",
        next,
      });
    }
    return idOf(element);
  };

  // Text, pictures and form fields, each with the box it must fit in.
  // Decorative parts (aria-hidden) are left out. A picture or field placed
  // with absolute or fixed positioning, or a transform, sits where it does
  // on purpose; only the screen edges limit it.
  const media = "img, svg, video, canvas, iframe, object, embed";
  const fields = "input:not([type=hidden]), select, textarea";
  const content: MeasuredContent[] = [];
  for (const element of elements) {
    if (element.closest('[aria-hidden="true"]')) continue;
    if (element.parentElement?.closest(`${media}, select, textarea`)) continue;
    if (element.matches(`${media}, ${fields}`)) {
      const style = styleOf(element);
      if (
        style.position === "absolute" ||
        style.position === "fixed" ||
        moved(style)
      ) {
        continue;
      }
      const box = toBox(element.getBoundingClientRect());
      if (!showsSomething(box)) continue;
      content.push({
        label: describe(element),
        kind: element.matches(media) ? "media" : "field",
        ownerId: idOf(element),
        boxes: [box],
        containerId: containerOf(element.parentElement),
      });
      continue;
    }
    const nodes = ownTextNodes(element);
    if (nodes.length === 0) continue;
    // Each line as tall as its line box, where that is less than the
    // glyphs' full height: a heading with `leading-none` fits its box.
    const lineHeight = Number.parseFloat(styleOf(element).lineHeight);
    const boxes = nodes
      .flatMap(textRects)
      .filter((box) => box.right > box.left && box.bottom > box.top)
      .map((box) => {
        if (!(lineHeight > 0)) return box;
        const middle = (box.top + box.bottom) / 2;
        return {
          ...box,
          top: Math.max(box.top, middle - lineHeight / 2),
          bottom: Math.min(box.bottom, middle + lineHeight / 2),
        };
      });
    if (boxes.length === 0) continue;
    content.push({
      label: `the text of ${describe(element)}`,
      kind: "text",
      ownerId: idOf(element),
      boxes,
      containerId: containerOf(element),
    });
  }

  // ---- Layers ---------------------------------------------------------------
  // A pinned box that shows nothing, such as the visually hidden native
  // select React Aria keeps for a Select's form value and validation, is
  // not a layer.
  const unmarkedPinned = elements
    .filter((element) => {
      const { position } = styleOf(element);
      return (
        (position === "fixed" || position === "sticky") &&
        element.closest(layerSelector) === null &&
        showsSomething(toBox(element.getBoundingClientRect()))
      );
    })
    .map(describe);

  // Whether a block inset is set rather than `auto`. getComputedStyle
  // reports a fixed box's used offsets instead, so the typed computed value
  // is read; without it both count as set and the box's place decides.
  const insetSet = (element: Element, side: "top" | "bottom") => {
    const typed = element.computedStyleMap?.().get(side);
    return typed === undefined || typed.toString() !== "auto";
  };
  const layers = elements.flatMap((element) => {
    const kind = layerKindOf(element);
    if (kind === undefined) return [];
    const box = toBox(element.getBoundingClientRect());
    return [
      {
        element,
        id: idOf(element),
        kind,
        label: describe(element),
        position: styleOf(element).position,
        pinned: {
          top: insetSet(element, "top"),
          bottom: insetSet(element, "bottom"),
        },
        box: { start: box, end: box },
      },
    ];
  });

  // What layers must not cover: text, media and controls. Decorative parts
  // (aria-hidden) are left out. Only needed when the page has layers.
  const mediaOrControl =
    "img, svg, video, canvas, iframe, button, select, textarea, input:not([type=hidden]), a[href], [role=button], [role=link]";
  const controls =
    "button, select, textarea, input, a[href], [role=button], [role=link]";
  const submits = (element: Element) => {
    if (element instanceof HTMLButtonElement) {
      return element.type === "submit" && element.form !== null;
    }
    if (element instanceof HTMLInputElement) {
      return (
        ["submit", "image"].includes(element.type) && element.form !== null
      );
    }
    return false;
  };
  const atoms: {
    label: string;
    interactive: boolean;
    submit: boolean;
    layerId: number | null;
    measure: () => Box[];
    boxes: { start: Box[]; end: Box[] };
  }[] = [];
  const layerIdOf = (element: Element) => {
    const layer = element.closest(layerSelector);
    return layer === null ? null : idOf(layer);
  };
  for (const element of layers.length > 0 ? elements : []) {
    if (element.closest('[aria-hidden="true"]')) continue;
    // An SVG counts as one picture, not as its shapes and labels.
    if (element.parentElement?.closest("svg")) continue;
    if (element.matches(mediaOrControl)) {
      const measure = () => {
        const box = clipTo(
          toBox(element.getBoundingClientRect()),
          clipFor(element),
        );
        return showsSomething(box) ? [box] : [];
      };
      atoms.push({
        label: describe(element),
        interactive: element.matches(controls),
        submit: submits(element),
        layerId: layerIdOf(element),
        measure,
        boxes: { start: measure(), end: [] },
      });
      // A button's or link's own text is part of it.
      continue;
    }
    for (const node of ownTextNodes(element)) {
      const measure = () =>
        textRects(node)
          .map((box) => clipTo(box, clipOf(element)))
          .filter(showsSomething);
      atoms.push({
        label: `the text of ${describe(element)}`,
        interactive: false,
        submit: false,
        layerId: layerIdOf(element),
        measure,
        boxes: { start: measure(), end: [] },
      });
    }
  }

  // Where a dialog overlaps the header or a sticky bar, the dialog must be
  // what shows: ask the browser what is on top in the middle of the overlap.
  const screen = {
    left: viewportLeft,
    top: 0,
    right: viewportRight,
    bottom: viewportHeight,
  };
  // An open modal makes the rest of the page inert (React Aria hides
  // everything outside the panel, the backdrop included), and the browser's
  // hit test skips inert elements, so it would see through them to the
  // body. Inert is lifted while asking and put back at once.
  const inertElements = [...document.querySelectorAll("[inert]")].map(
    (element) => [element, element.getAttribute("inert") ?? ""] as const,
  );
  for (const [element] of inertElements) element.removeAttribute("inert");
  const dialogPaint = layers.flatMap((dialog) =>
    dialog.kind !== "dialog"
      ? []
      : layers.flatMap((layer) => {
          if (layer.kind !== "header" && layer.kind !== "sticky") return [];
          const shared = clipTo(
            clipTo(dialog.box.start, layer.box.start),
            screen,
          );
          if (!showsSomething(shared)) return [];
          const hit = document.elementFromPoint(
            (shared.left + shared.right) / 2,
            (shared.top + shared.bottom) / 2,
          );
          return [
            {
              dialogId: dialog.id,
              layerId: layer.id,
              // Any dialog layer counts: a dialog's backdrop and its panel
              // are separate layers, and the panel above the backdrop is
              // still the dialog showing (src/components/ui/dialog.tsx).
              dialogOnTop:
                hit !== null &&
                layers.some(
                  (other) =>
                    other.kind === "dialog" && other.element.contains(hit),
                ),
            },
          ];
        }),
  );
  for (const [element, value] of inertElements) {
    element.setAttribute("inert", value);
  }

  const scrollWidth = root.scrollWidth;

  // ---- At the end of the page ---------------------------------------------
  scrollTo(root.scrollHeight);
  clipCaches = new Map();
  for (const layer of layers) {
    layer.box.end = toBox(layer.element.getBoundingClientRect());
  }
  for (const atom of atoms) {
    atom.boxes.end = atom.measure();
  }
  scrollTo(originalTop);

  return {
    viewportLeft,
    viewportWidth,
    viewportHeight,
    scrollWidth,
    direction: getComputedStyle(root).direction === "rtl" ? "rtl" : "ltr",
    elements: measuredElements,
    content,
    containers: [...containers.values()],
    unmarkedPinned,
    layers: layers.map(({ id, kind, label, position, pinned, box }) => ({
      id,
      kind,
      label,
      position,
      pinned,
      box,
    })),
    atoms: atoms.map(({ label, interactive, submit, layerId, boxes }) => ({
      label,
      interactive,
      submit,
      layerId,
      boxes,
    })),
    dialogPaint,
  };
}

/** Every layout rule the page breaks right now; empty when it is safe. */
export async function checkLayout(page: Page): Promise<LayoutIssue[]> {
  const viewport = page.viewportSize();
  if (viewport === null) {
    throw new Error("the layout check needs a page with a fixed viewport");
  }
  const measured = await page.evaluate(measureLayout, MEASURE_OPTIONS);
  return findLayoutIssues({
    ...measured,
    deviceWidth: viewport.width,
    layers: measured.layers.flatMap(({ kind, ...layer }) =>
      isLayerKind(kind) ? [{ ...layer, kind }] : [],
    ),
  });
}

/**
 * Fails the test, naming each offending element, if the page scrolls
 * sideways, content spills out of or is cut off by its box, or a header,
 * sticky bar, dialog or toast covers what it must not.
 */
export async function expectLayoutSafe(page: Page): Promise<void> {
  await test.step(
    "layout safety check",
    async () => {
      const issues = await checkLayout(page);
      if (issues.length === 0) return;
      const viewport = page.viewportSize();
      const size = viewport
        ? ` at ${viewport.width} × ${viewport.height} px`
        : "";
      throw new Error(formatLayoutReport(issues, `on ${page.url()}${size}`));
    },
    { box: true },
  );
}
