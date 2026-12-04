// The rules of the layout-safety check (P0-18, D-026), as pure functions.
// tests/e2e/support/layout.ts measures the page in the browser and hands the
// numbers to findLayoutIssues(); every decision is made here, so
// tests/unit/layout-geometry.test.ts can check each rule without a browser.
// docs/UI.md ("How the layout check works") explains the rules to people
// building pages and components.

/** A rectangle in CSS pixels, relative to the viewport (getBoundingClientRect). */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export type Direction = "ltr" | "rtl";

/**
 * Allowance for sub-pixel rounding, in CSS pixels. Under 1 px, so an element
 * 1 px wider than the screen (321 px at 320 px) still fails.
 */
export const TOLERANCE_PX = 0.5;

/** The attribute that components put on their root element to opt in. */
export const LAYOUT_ATTRIBUTE = "data-layout";

/**
 * Layers that sit above the page: the site header, sticky bars (the phone
 * buy bar, a sticky buy box), dialogs and sheets, and toasts.
 */
export const LAYER_KINDS = ["header", "sticky", "dialog", "toast"] as const;
export type LayerKind = (typeof LAYER_KINDS)[number];

export function isLayerKind(value: string): value is LayerKind {
  return LAYER_KINDS.some((kind) => kind === value);
}

/**
 * Marks an intentional sideways scroller (a wide table on a tablet, the
 * compare view): what is inside it may extend past the screen edge.
 */
export const SCROLLER = "scroller";

/**
 * Which scroll position a layer is checked at. A layer pinned to the top of
 * the screen must not cover the start of the page, one pinned to the bottom
 * must not cover its end, and anything else is checked at both.
 */
export type Anchor = "start" | "end" | "both";

/**
 * Which block insets a fixed or sticky layer sets (`top`, `bottom`, or
 * their logical forms), as opposed to `auto`: the edge it is pinned to.
 */
export interface Pinned {
  readonly top: boolean;
  readonly bottom: boolean;
}

/**
 * How a box treats content that reaches past it along one axis: shows it
 * (`visible`), hides it (`clip`: `overflow: hidden` or `clip`), or lets the
 * reader scroll to it (`scroll`: `auto`, `scroll`, or a declared scroller).
 */
export type OverflowMode = "visible" | "clip" | "scroll";

export type ScrollPosition = "start" | "end";

export function width(box: Box): number {
  return box.right - box.left;
}

export function height(box: Box): number {
  return box.bottom - box.top;
}

/** The shared area of two boxes, or null if they only touch or are apart. */
export function intersection(a: Box, b: Box): Box | null {
  const shared = {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
  return width(shared) > 0 && height(shared) > 0 ? shared : null;
}

/** True when two boxes share more than `tolerance` px in both directions. */
export function overlaps(a: Box, b: Box, tolerance = TOLERANCE_PX): boolean {
  const shared = intersection(a, b);
  return (
    shared !== null && width(shared) > tolerance && height(shared) > tolerance
  );
}

export interface HorizontalEscape {
  /** Logical edge: inline-end is where the page would scroll to. */
  readonly edge: "inline-start" | "inline-end";
  readonly side: "left" | "right";
  /** How far past the edge, in CSS px. */
  readonly by: number;
}

/**
 * Whether a box reaches past the left or right edge of the viewport. Past
 * the inline end (right in left-to-right pages, left in right-to-left ones)
 * the page scrolls sideways; past the inline start the content is cut off
 * where nobody can scroll to it. Both fail.
 */
export function horizontalEscape(
  box: Box,
  viewportWidth: number,
  direction: Direction,
  tolerance = TOLERANCE_PX,
): HorizontalEscape | null {
  const pastRight = box.right - viewportWidth;
  const pastLeft = -box.left;
  const side = pastRight >= pastLeft ? "right" : "left";
  const by = Math.max(pastRight, pastLeft);
  if (by <= tolerance) return null;
  const towardsInlineEnd = (side === "right") === (direction === "ltr");
  return { edge: towardsInlineEnd ? "inline-end" : "inline-start", side, by };
}

export interface ContentEscape {
  readonly axis: "x" | "y";
  readonly side: "left" | "right" | "top" | "bottom";
  /** How far past that side, in CSS px. */
  readonly by: number;
}

/**
 * How far boxes reach past the sides of a container's box, the worst side
 * along each axis, or null along an axis where they stay inside it.
 */
export function contentEscape(
  container: Box,
  boxes: readonly Box[],
  tolerance = TOLERANCE_PX,
): { readonly x: ContentEscape | null; readonly y: ContentEscape | null } {
  let x: ContentEscape | null = null;
  let y: ContentEscape | null = null;
  for (const box of boxes) {
    for (const [axis, side, by] of [
      ["x", "left", container.left - box.left],
      ["x", "right", box.right - container.right],
      ["y", "top", container.top - box.top],
      ["y", "bottom", box.bottom - container.bottom],
    ] as const) {
      if (by <= tolerance) continue;
      const worst = axis === "x" ? x : y;
      if (worst !== null && worst.by >= by) continue;
      if (axis === "x") x = { axis, side, by };
      else y = { axis, side, by };
    }
  }
  return { x, y };
}

/**
 * The scroll position(s) a layer is checked at. Only `fixed` and `sticky`
 * layers stay on screen while the page scrolls, and the edge they are pinned
 * to says which end of the page they can hide: `top` set, the start;
 * `bottom` set, the end. A sticky layer with neither scrolls with the page,
 * so it is checked at both. When a fixed layer sets both or neither (or the
 * browser can't tell), where it sits decides: in the top half of the screen,
 * the start; in the bottom half, the end; taller than half the screen (a
 * side drawer), both.
 */
export function anchorOf(
  position: string,
  pinned: Pinned,
  box: Box,
  viewportHeight: number,
): Anchor {
  if (position !== "fixed" && position !== "sticky") return "both";
  if (pinned.top !== pinned.bottom) return pinned.top ? "start" : "end";
  if (position === "sticky" && !pinned.top) return "both";
  if (height(box) > viewportHeight / 2) return "both";
  return (box.top + box.bottom) / 2 < viewportHeight / 2 ? "start" : "end";
}

export function positionsFor(anchor: Anchor): readonly ScrollPosition[] {
  return anchor === "both" ? ["start", "end"] : [anchor];
}

/** Boxes measured at each scroll position. */
export type AtPositions<T> = Readonly<Record<ScrollPosition, T>>;

export interface MeasuredElement {
  readonly id: number;
  readonly parentId: number | null;
  readonly label: string;
  readonly box: Box;
}

/** A piece of content: the text of one element, a picture or a form field. */
export interface MeasuredContent {
  /** `the text of <p#intro>`, `<img.logo>` or `<input#email>`. */
  readonly label: string;
  /** Pictures (img, svg, video, canvas, iframe) may be cropped on purpose. */
  readonly kind: "text" | "media" | "field";
  /** The element the text belongs to, or the picture or field itself. */
  readonly ownerId: number;
  /**
   * Its boxes: one per line of text, as tall as the line (not the glyphs'
   * full height, which tight line heights exceed on purpose), or the
   * element's border box.
   */
  readonly boxes: readonly Box[];
  /**
   * The innermost box it must fit in: for text, the box that lays out its
   * lines (its element, or the nearest one that isn't inline); for a picture
   * or field, its parent's box. null at the top of the page.
   */
  readonly containerId: number | null;
}

/** A box that holds content, which the content rules measure against. */
export interface MeasuredContainer {
  readonly id: number;
  readonly label: string;
  /** Its padding box: inside the border, where content shows. */
  readonly box: Box;
  readonly overflow: { readonly x: OverflowMode; readonly y: OverflowMode };
  /**
   * It truncates its own lines on purpose: with an ellipsis
   * (`text-overflow`, sideways) or a line clamp (downwards).
   */
  readonly truncates: { readonly x: boolean; readonly y: boolean };
  /**
   * How it is placed. `flow`: by the page's layout. `positioned` (absolute
   * or fixed): where it sits is chosen on purpose, so its content is checked
   * against it, and past it only for being cut off by a box further out.
   * `transformed`: moved on purpose with its content, such as a carousel
   * track narrower than its slides; content may reach past it unless it cuts
   * the content off, and nothing further out is checked.
   */
  readonly placement: "flow" | "positioned" | "transformed";
  /**
   * The next box out: its parent's box, or for a positioned box, its
   * containing block's. null at the top of the page.
   */
  readonly next: number | null;
}

export interface MeasuredLayer {
  readonly id: number;
  readonly kind: LayerKind;
  readonly label: string;
  /** Computed `position`. */
  readonly position: string;
  /** Which block insets it sets; see {@link anchorOf}. */
  readonly pinned: Pinned;
  readonly box: AtPositions<Box>;
}

export interface MeasuredAtom {
  readonly label: string;
  /** A link, button or form control. */
  readonly interactive: boolean;
  /** A button that submits a form. */
  readonly submit: boolean;
  /** The innermost layer it is part of, or null for page content. */
  readonly layerId: number | null;
  /** Its visible boxes (one per line of text); empty when hidden. */
  readonly boxes: AtPositions<readonly Box[]>;
}

export interface DialogPaint {
  readonly dialogId: number;
  readonly layerId: number;
  /** The dialog is what shows where the two overlap. */
  readonly dialogOnTop: boolean;
}

export interface LayoutSnapshot {
  /** The screen width the test set (the Playwright project's viewport). */
  readonly deviceWidth: number;
  /**
   * Where the page's layout width starts, in the same coordinates as every
   * box: 0, except where a phone widens its viewport around a right-to-left
   * page that overflows to the left.
   */
  readonly viewportLeft: number;
  /** document.documentElement.clientWidth: the page's layout width. */
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly scrollWidth: number;
  readonly direction: Direction;
  /** Visible elements outside intentional scrollers, at the start of the page. */
  readonly elements: readonly MeasuredElement[];
  readonly content: readonly MeasuredContent[];
  readonly containers: readonly MeasuredContainer[];
  /** Fixed or sticky elements that are not part of a declared layer. */
  readonly unmarkedPinned: readonly string[];
  readonly layers: readonly MeasuredLayer[];
  readonly atoms: readonly MeasuredAtom[];
  readonly dialogPaint: readonly DialogPaint[];
}

export type LayoutRule =
  | "page-overflow"
  | "viewport-width"
  | "element-overflow"
  | "content-overflow"
  | "clipped-content"
  | "unmarked-layer"
  | "layer-covers-content"
  | "layers-overlap"
  | "dialog-outside-viewport"
  | "dialog-covered"
  | "toast-covers-control";

export interface LayoutIssue {
  readonly rule: LayoutRule;
  readonly message: string;
}

const px = (value: number): string =>
  `${Number.isInteger(value) ? value : value.toFixed(1)} px`;

/**
 * The offenders whose parent is not itself an offender: when a wide box
 * drags its children past the edge, the box is the one to fix.
 */
export function outermost<T extends { id: number; parentId: number | null }>(
  offenders: readonly T[],
): T[] {
  const ids = new Set(offenders.map((offender) => offender.id));
  return offenders.filter(
    (offender) => offender.parentId === null || !ids.has(offender.parentId),
  );
}

/** A box moved into the coordinates of the page's layout width. */
function fromViewportLeft(box: Box, viewportLeft: number): Box {
  return {
    left: box.left - viewportLeft,
    top: box.top,
    right: box.right - viewportLeft,
    bottom: box.bottom,
  };
}

function pageWidthIssues(snapshot: LayoutSnapshot): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  if (snapshot.viewportWidth > snapshot.deviceWidth) {
    issues.push({
      rule: "viewport-width",
      message: `the page lays out ${px(snapshot.viewportWidth)} wide on a ${px(snapshot.deviceWidth)} screen; is the viewport meta tag (width=device-width) missing?`,
    });
  }
  if (snapshot.scrollWidth > snapshot.viewportWidth) {
    issues.push({
      rule: "page-overflow",
      message: `the page is ${px(snapshot.scrollWidth)} wide, ${px(snapshot.scrollWidth - snapshot.viewportWidth)} wider than the ${px(snapshot.viewportWidth)} viewport, so it scrolls sideways`,
    });
  }

  const escapes = snapshot.elements.flatMap((element) => {
    const escape = horizontalEscape(
      fromViewportLeft(element.box, snapshot.viewportLeft),
      snapshot.viewportWidth,
      snapshot.direction,
    );
    return escape ? [{ ...element, escape }] : [];
  });
  for (const { label, escape } of outermost(escapes)) {
    issues.push({
      rule: "element-overflow",
      message: `${label} reaches ${px(escape.by)} past the ${escape.edge} (${escape.side}) edge of the ${px(snapshot.viewportWidth)} viewport`,
    });
  }
  return issues;
}

/** The part of a box a container lets show along the axes it clips or scrolls. */
function clipAlong(
  box: Box,
  area: Box,
  overflow: MeasuredContainer["overflow"],
): Box {
  const x = overflow.x !== "visible";
  const y = overflow.y !== "visible";
  return {
    left: x ? Math.max(box.left, area.left) : box.left,
    right: x ? Math.min(box.right, area.right) : box.right,
    top: y ? Math.max(box.top, area.top) : box.top,
    bottom: y ? Math.min(box.bottom, area.bottom) : box.bottom,
  };
}

type ContentRule = "content-overflow" | "clipped-content";

interface ContentFinding {
  readonly rule: ContentRule;
  readonly escape: ContentEscape;
}

/**
 * Whether content reaching past a container is a problem. Content that
 * shows past a box spills over what is next to it; content that a box hides
 * is cut off, unless the box truncates its own lines on purpose (an
 * ellipsis sideways, a line clamp downwards) or the content is a picture,
 * which may be cropped. Past a box the reader can scroll, nothing is lost.
 * Beyond a positioned box only being cut off counts, and content hidden
 * completely there is hidden on purpose.
 */
function judgeContent(
  content: MeasuredContent,
  boxes: readonly Box[],
  container: MeasuredContainer,
  ownLines: boolean,
  clipOnly: boolean,
): ContentFinding | null {
  const escapes = contentEscape(container.box, boxes);
  let worst: ContentFinding | null = null;
  for (const escape of [escapes.x, escapes.y]) {
    if (escape === null) continue;
    const mode = container.overflow[escape.axis];
    let rule: ContentRule | null = null;
    if (mode === "visible") {
      rule = clipOnly ? null : "content-overflow";
    } else if (mode === "clip") {
      const truncated =
        content.kind === "text" &&
        (escape.axis === "x"
          ? ownLines && container.truncates.x
          : container.truncates.y);
      const hiddenOnPurpose =
        clipOnly && boxes.every((box) => !intersection(box, container.box));
      rule =
        truncated || content.kind === "media" || hiddenOnPurpose
          ? null
          : "clipped-content";
    }
    if (rule !== null && (worst === null || escape.by > worst.escape.by)) {
      worst = { rule, escape };
    }
  }
  return worst;
}

const CONTENT_HINTS: Readonly<
  Record<ContentRule, Readonly<Record<ContentEscape["axis"], string>>>
> = {
  "content-overflow": {
    x: "let long words and URLs wrap (overflow-wrap: anywhere), truncate long names with an ellipsis, and give flex and grid children min-width: 0",
    y: "use min-height instead of a fixed height",
  },
  "clipped-content": {
    x: "let it wrap (overflow-wrap: anywhere), truncate it with an ellipsis (truncate), or give flex and grid children min-width: 0",
    y: "use min-height instead of a fixed height, or line-clamp to cut lines on purpose",
  },
};

/**
 * Text, pictures and fields fit the boxes that hold them. Each piece of
 * content is followed out through the boxes around it until one it reaches
 * past, which is the box to fix; each box is reported once, with the
 * content that reaches furthest past it.
 */
function contentIssues(snapshot: LayoutSnapshot): LayoutIssue[] {
  const containers = new Map(
    snapshot.containers.map((container) => [container.id, container]),
  );
  const worst = new Map<
    string,
    ContentFinding & {
      readonly content: MeasuredContent;
      readonly container: MeasuredContainer;
    }
  >();

  for (const content of snapshot.content) {
    let boxes = content.boxes;
    let clipOnly = false;
    let id = content.containerId;
    for (let depth = 0; id !== null && boxes.length > 0; depth++) {
      const container = containers.get(id);
      // A box with no area hides its content on purpose (a collapsed
      // section, visually hidden text).
      if (
        container === undefined ||
        width(container.box) <= 1 ||
        height(container.box) <= 1
      ) {
        break;
      }
      const finding = judgeContent(
        content,
        boxes,
        container,
        content.kind === "text" && depth === 0,
        clipOnly || container.placement === "transformed",
      );
      if (finding !== null) {
        const key = `${finding.rule} ${container.id}`;
        const previous = worst.get(key);
        if (previous === undefined || finding.escape.by > previous.escape.by) {
          worst.set(key, { ...finding, content, container });
        }
        break;
      }
      boxes = boxes
        .map((box) => clipAlong(box, container.box, container.overflow))
        .filter((box) => width(box) > 0 && height(box) > 0);
      if (container.placement === "transformed") break;
      if (container.placement === "positioned") clipOnly = true;
      id = container.next;
    }
  }

  return [...worst.values()].map(({ rule, escape, content, container }) => {
    const where =
      content.ownerId === container.id ? "its box" : container.label;
    const side =
      escape.axis === "x"
        ? `the ${escape.side} side of ${where}`
        : `the ${escape.side} of ${where}`;
    const hint = CONTENT_HINTS[rule][escape.axis];
    return {
      rule,
      message:
        rule === "content-overflow"
          ? `${content.label} reaches ${px(escape.by)} past ${side}; ${hint}`
          : `${content.label} is cut off: it reaches ${px(escape.by)} past ${side}, which hides what overflows; ${hint}`,
    };
  });
}

function layerIssues(snapshot: LayoutSnapshot): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const reported = new Set<string>();
  const report = (rule: LayoutRule, message: string) => {
    if (reported.has(message)) return;
    reported.add(message);
    issues.push({ rule, message });
  };

  for (const label of snapshot.unmarkedPinned) {
    report(
      "unmarked-layer",
      `${label} is fixed or sticky but declares no layer; add data-layout="header", "sticky", "dialog" or "toast" so the overlap check covers it`,
    );
  }

  const byKind = (...kinds: LayerKind[]) =>
    snapshot.layers.filter((layer) => kinds.includes(layer.kind));
  const bars = byKind("header", "sticky");
  const dialogs = byKind("dialog");
  const toasts = byKind("toast");
  const content = snapshot.atoms.filter((atom) => atom.layerId === null);
  const anchor = (layer: MeasuredLayer) =>
    anchorOf(
      layer.position,
      layer.pinned,
      layer.box.start,
      snapshot.viewportHeight,
    );

  // Headers and sticky bars never hide content the reader can't scroll out
  // from under them.
  for (const bar of bars) {
    for (const position of positionsFor(anchor(bar))) {
      for (const atom of content) {
        if (
          atom.boxes[position].some((box) => overlaps(bar.box[position], box))
        ) {
          report(
            "layer-covers-content",
            `${bar.label} covers ${atom.label} with the page scrolled to the ${position}; give the page room for the ${bar.kind} (padding or a sticky position in the flow)`,
          );
        }
      }
    }
  }

  // Header, sticky bars and toasts never sit on top of each other.
  const pinned = [...bars, ...toasts];
  for (const [index, first] of pinned.entries()) {
    for (const second of pinned.slice(index + 1)) {
      const position = (["start", "end"] as const).find((at) =>
        overlaps(first.box[at], second.box[at]),
      );
      if (position) {
        report(
          "layers-overlap",
          `${first.label} and ${second.label} overlap with the page scrolled to the ${position}`,
        );
      }
    }
  }

  // Dialogs keep their close button on screen and show above the header and
  // sticky bars.
  for (const dialog of dialogs) {
    const box = fromViewportLeft(dialog.box.start, snapshot.viewportLeft);
    const outside = Math.max(
      -box.left,
      -box.top,
      box.right - snapshot.viewportWidth,
      box.bottom - snapshot.viewportHeight,
    );
    if (outside > TOLERANCE_PX) {
      report(
        "dialog-outside-viewport",
        `${dialog.label} reaches ${px(outside)} past the edge of the ${px(snapshot.viewportWidth)} × ${px(snapshot.viewportHeight)} viewport; dialogs fit the screen and scroll inside themselves`,
      );
    }
  }
  for (const paint of snapshot.dialogPaint) {
    const dialog = snapshot.layers.find((layer) => layer.id === paint.dialogId);
    const layer = snapshot.layers.find((other) => other.id === paint.layerId);
    if (
      dialog &&
      layer &&
      !paint.dialogOnTop &&
      overlaps(dialog.box.start, layer.box.start)
    ) {
      report(
        "dialog-covered",
        `${layer.label} shows on top of ${dialog.label}; dialogs use the z-dialog layer, above the header and sticky bars`,
      );
    }
  }

  // Toasts never cover a form's submit button, nor any button, link or
  // field of an open dialog (docs/UI.md). Page content is checked where the
  // toast is pinned, as the header and bars are; a dialog stays put.
  const dialogIds = new Set(dialogs.map((dialog) => dialog.id));
  const dialogControls = snapshot.atoms.filter(
    (atom) =>
      atom.interactive && atom.layerId !== null && dialogIds.has(atom.layerId),
  );
  const submitButtons = content.filter((atom) => atom.submit);
  for (const toast of toasts) {
    const covered = [
      ...dialogControls.map((control) => ({
        control,
        positions: ["start", "end"] as const,
      })),
      ...submitButtons.map((control) => ({
        control,
        positions: positionsFor(anchor(toast)),
      })),
    ];
    for (const { control, positions } of covered) {
      const position = positions.find((at) =>
        control.boxes[at].some((box) => overlaps(toast.box[at], box)),
      );
      if (position) {
        report(
          "toast-covers-control",
          `${toast.label} covers ${control.label} with the page scrolled to the ${position}; toasts never cover a submit button or a dialog's controls`,
        );
      }
    }
  }
  return issues;
}

/** Every rule the page breaks; an empty list means the layout is safe. */
export function findLayoutIssues(snapshot: LayoutSnapshot): LayoutIssue[] {
  return [
    ...pageWidthIssues(snapshot),
    ...contentIssues(snapshot),
    ...layerIssues(snapshot),
  ];
}

/** Issues listed per rule, at most `limit` each, for a test failure message. */
export function formatLayoutReport(
  issues: readonly LayoutIssue[],
  context: string,
  limit = 10,
): string {
  const lines = [`Layout check failed ${context}:`];
  const rules = [...new Set(issues.map((issue) => issue.rule))];
  for (const rule of rules) {
    const ofRule = issues.filter((issue) => issue.rule === rule);
    for (const issue of ofRule.slice(0, limit)) {
      lines.push(`  - [${rule}] ${issue.message}`);
    }
    if (ofRule.length > limit) {
      lines.push(`  - [${rule}] and ${ofRule.length - limit} more`);
    }
  }
  return lines.join("\n");
}
