import { describe, expect, it } from "vitest";

import {
  anchorOf,
  contentEscape,
  findLayoutIssues,
  formatLayoutReport,
  horizontalEscape,
  intersection,
  isLayerKind,
  outermost,
  overlaps,
  positionsFor,
  type Box,
  type LayoutSnapshot,
  type MeasuredAtom,
  type MeasuredContainer,
  type MeasuredContent,
  type MeasuredLayer,
  type Pinned,
} from "../e2e/support/layout-geometry";

const box = (
  left: number,
  top: number,
  right: number,
  bottom: number,
): Box => ({
  left,
  top,
  right,
  bottom,
});

/** A 320 × 568 phone screen with nothing on it. */
function snapshot(overrides: Partial<LayoutSnapshot> = {}): LayoutSnapshot {
  return {
    deviceWidth: 320,
    viewportLeft: 0,
    viewportWidth: 320,
    viewportHeight: 568,
    scrollWidth: 320,
    direction: "ltr",
    elements: [],
    content: [],
    containers: [],
    unmarkedPinned: [],
    layers: [],
    atoms: [],
    dialogPaint: [],
    ...overrides,
  };
}

const NOT_PINNED: Pinned = { top: false, bottom: false };
const TOP: Pinned = { top: true, bottom: false };
const BOTTOM: Pinned = { top: false, bottom: true };

/** A layer that doesn't move (fixed), or that moves by `scrolled` px at the end. */
function layer(
  id: number,
  kind: MeasuredLayer["kind"],
  start: Box,
  { position = "fixed", scrolled = 0, pinned = NOT_PINNED } = {},
): MeasuredLayer {
  return {
    id,
    kind,
    label: `<div#${kind}>`,
    position,
    pinned,
    box: {
      start,
      end: box(
        start.left,
        start.top - scrolled,
        start.right,
        start.bottom - scrolled,
      ),
    },
  };
}

/** Page content that scrolls up by `scrolled` px at the end of the page. */
function atom(
  label: string,
  start: Box,
  {
    scrolled = 0,
    interactive = false,
    submit = false,
    layerId = null as number | null,
  } = {},
): MeasuredAtom {
  return {
    label,
    interactive,
    submit,
    layerId,
    boxes: {
      start: [start],
      end: [
        box(
          start.left,
          start.top - scrolled,
          start.right,
          start.bottom - scrolled,
        ),
      ],
    },
  };
}

/** A box that holds content; overflow visible and in the flow unless told. */
function container(
  id: number,
  label: string,
  padding: Box,
  {
    next = null as number | null,
    overflow = "visible" as MeasuredContainer["overflow"]["x"],
    overflowY = undefined as MeasuredContainer["overflow"]["y"] | undefined,
    truncates = { x: false, y: false },
    placement = "flow" as MeasuredContainer["placement"],
  } = {},
): MeasuredContainer {
  return {
    id,
    label,
    box: padding,
    overflow: { x: overflow, y: overflowY ?? overflow },
    truncates,
    placement,
    next,
  };
}

/** Text whose lines are `boxes`, held by element `ownerId` and laid out by `containerId`. */
function text(
  label: string,
  boxes: Box[],
  containerId: number,
  ownerId = containerId,
): MeasuredContent {
  return {
    label: `the text of ${label}`,
    kind: "text",
    ownerId,
    boxes,
    containerId,
  };
}

const rules = (issues: { rule: string }[]) => issues.map((issue) => issue.rule);

describe("intersection and overlaps", () => {
  it("finds the shared area of two boxes", () => {
    expect(intersection(box(0, 0, 100, 50), box(80, 40, 200, 90))).toEqual(
      box(80, 40, 100, 50),
    );
  });

  it("treats boxes that only touch as apart", () => {
    // A 64 px header and content that starts right below it.
    expect(intersection(box(0, 0, 320, 64), box(0, 64, 320, 100))).toBeNull();
    expect(overlaps(box(0, 0, 320, 64), box(0, 64, 320, 100))).toBe(false);
  });

  it("allows sub-pixel overlaps from rounding but not a whole pixel", () => {
    expect(overlaps(box(0, 0, 320, 64.4), box(0, 64, 320, 100))).toBe(false);
    expect(overlaps(box(0, 0, 320, 65), box(0, 64, 320, 100))).toBe(true);
  });

  it("needs an overlap in both directions", () => {
    // Side by side with a 1 px shared column but no shared height.
    expect(overlaps(box(0, 0, 100, 50), box(99, 50, 200, 90))).toBe(false);
    expect(overlaps(box(0, 0, 100, 50), box(200, 0, 300, 50))).toBe(false);
  });
});

describe("horizontalEscape", () => {
  it("fails an element 1 px wider than a 320 px screen", () => {
    expect(horizontalEscape(box(0, 0, 321, 20), 320, "ltr")).toEqual({
      edge: "inline-end",
      side: "right",
      by: 1,
    });
  });

  it("passes an element exactly as wide as the screen, and sub-pixel rounding", () => {
    expect(horizontalEscape(box(0, 0, 320, 20), 320, "ltr")).toBeNull();
    expect(horizontalEscape(box(-0.3, 0, 320.4, 20), 320, "ltr")).toBeNull();
  });

  it("fails content cut off past the inline start, where nobody can scroll", () => {
    expect(horizontalEscape(box(-24, 0, 100, 20), 320, "ltr")).toEqual({
      edge: "inline-start",
      side: "left",
      by: 24,
    });
  });

  it("uses the logical edges in a right-to-left page", () => {
    // Right-to-left pages overflow to the left, their inline end.
    expect(horizontalEscape(box(-30, 0, 300, 20), 320, "rtl")).toEqual({
      edge: "inline-end",
      side: "left",
      by: 30,
    });
    expect(horizontalEscape(box(10, 0, 330, 20), 320, "rtl")).toEqual({
      edge: "inline-start",
      side: "right",
      by: 10,
    });
  });

  it("reports the side an element is furthest past", () => {
    expect(horizontalEscape(box(-5, 0, 340, 20), 320, "ltr")).toMatchObject({
      side: "right",
      by: 20,
    });
  });
});

describe("contentEscape", () => {
  const cell = box(16, 0, 216, 48);

  it("passes content inside its box", () => {
    expect(
      contentEscape(cell, [box(16, 0, 200, 24), box(16, 24, 216, 48)]),
    ).toEqual({ x: null, y: null });
  });

  it("finds the worst side along each axis", () => {
    expect(
      contentEscape(cell, [box(16, 0, 260, 24), box(16, 24, 400, 48)]),
    ).toEqual({ x: { axis: "x", side: "right", by: 184 }, y: null });
    expect(contentEscape(cell, [box(-40, 0, 200, 24)]).x).toEqual({
      axis: "x",
      side: "left",
      by: 56,
    });
    expect(
      contentEscape(cell, [box(16, -10, 200, 24), box(16, 24, 200, 97)]).y,
    ).toEqual({ axis: "y", side: "bottom", by: 49 });
  });

  it("allows sub-pixel rounding", () => {
    expect(contentEscape(cell, [box(15.6, 0, 216.4, 48.5)])).toEqual({
      x: null,
      y: null,
    });
  });
});

describe("anchorOf", () => {
  it("checks a layer that scrolls with the page at both ends", () => {
    expect(anchorOf("static", NOT_PINNED, box(0, 0, 320, 64), 568)).toBe(
      "both",
    );
    expect(anchorOf("absolute", TOP, box(0, 500, 320, 560), 568)).toBe("both");
    expect(positionsFor("both")).toEqual(["start", "end"]);
  });

  it("checks a pinned layer at the end of the page it is pinned to", () => {
    expect(anchorOf("fixed", TOP, box(0, 0, 320, 64), 568)).toBe("start");
    expect(anchorOf("sticky", TOP, box(0, 0, 320, 64), 568)).toBe("start");
    expect(anchorOf("fixed", BOTTOM, box(0, 496, 320, 568), 568)).toBe("end");
    expect(positionsFor("end")).toEqual(["end"]);
  });

  it("goes by the inset, not by where a layer happens to sit", () => {
    // A sticky table header or tab bar below the middle of the first screen
    // sticks to the top once scrolled: covering content then is its job.
    expect(anchorOf("sticky", TOP, box(0, 400, 320, 440), 568)).toBe("start");
    expect(anchorOf("fixed", BOTTOM, box(0, 40, 320, 100), 568)).toBe("end");
  });

  it("checks a sticky layer with no block inset at both ends", () => {
    // Sticky sideways only, such as the compare view's first column.
    expect(anchorOf("sticky", NOT_PINNED, box(0, 400, 120, 440), 568)).toBe(
      "both",
    );
  });

  it("falls back to where a fixed layer sits when it sets both insets or neither", () => {
    const both = { top: true, bottom: true };
    expect(anchorOf("fixed", both, box(0, 0, 320, 64), 568)).toBe("start");
    expect(anchorOf("fixed", NOT_PINNED, box(0, 496, 320, 568), 568)).toBe(
      "end",
    );
    // Taller than half the screen, such as a side drawer.
    expect(anchorOf("fixed", both, box(0, 0, 280, 568), 568)).toBe("both");
  });
});

describe("outermost", () => {
  it("keeps the offenders whose parent is fine", () => {
    const offenders = [
      { id: 1, parentId: 0 },
      { id: 2, parentId: 1 },
      { id: 3, parentId: 2 },
      { id: 7, parentId: 6 },
      { id: 9, parentId: null },
    ];

    expect(outermost(offenders).map(({ id }) => id)).toEqual([1, 7, 9]);
  });
});

describe("isLayerKind", () => {
  it("accepts the four layer kinds only", () => {
    expect(["header", "sticky", "dialog", "toast"].every(isLayerKind)).toBe(
      true,
    );
    expect(isLayerKind("scroller")).toBe(false);
    expect(isLayerKind("footer")).toBe(false);
  });
});

describe("findLayoutIssues", () => {
  it("passes an empty, well-sized page", () => {
    expect(findLayoutIssues(snapshot())).toEqual([]);
  });

  it("fails a page wider than the screen and names the outermost wide element", () => {
    const issues = findLayoutIssues(
      snapshot({
        scrollWidth: 337,
        elements: [
          {
            id: 4,
            parentId: 3,
            label: '<div#too-wide> "321 px"',
            box: box(16, 100, 337, 120),
          },
          { id: 5, parentId: 4, label: "<span>", box: box(16, 100, 337, 120) },
        ],
      }),
    );

    expect(rules(issues)).toEqual(["page-overflow", "element-overflow"]);
    expect(issues[0]?.message).toContain(
      "17 px wider than the 320 px viewport",
    );
    expect(issues[1]?.message).toBe(
      '<div#too-wide> "321 px" reaches 17 px past the inline-end (right) edge of the 320 px viewport',
    );
  });

  it("fails an element past the edge even when overflow-x: hidden stops the scrolling", () => {
    const issues = findLayoutIssues(
      snapshot({
        elements: [
          { id: 1, parentId: 0, label: "<img>", box: box(0, 0, 640, 200) },
        ],
      }),
    );

    expect(rules(issues)).toEqual(["element-overflow"]);
  });

  it("fails a page laid out wider than a phone screen (no viewport meta tag)", () => {
    const issues = findLayoutIssues(
      snapshot({ viewportWidth: 980, scrollWidth: 980 }),
    );

    expect(rules(issues)).toEqual(["viewport-width"]);
    expect(issues[0]?.message).toContain("viewport meta tag");
  });

  it("measures the screen from where a phone's widened viewport puts the page", () => {
    // A right-to-left page that overflows 40 px to the left: the phone
    // widens its viewport, and the page's 320 px start 40 px in.
    const issues = findLayoutIssues(
      snapshot({
        direction: "rtl",
        viewportLeft: 40,
        scrollWidth: 360,
        elements: [
          { id: 1, parentId: 0, label: "<main>", box: box(40, 0, 360, 100) },
          { id: 2, parentId: 0, label: "<div#wide>", box: box(0, 0, 360, 8) },
        ],
      }),
    );

    expect(rules(issues)).toEqual(["page-overflow", "element-overflow"]);
    expect(issues[1]?.message).toBe(
      "<div#wide> reaches 40 px past the inline-end (left) edge of the 320 px viewport",
    );
  });

  describe("content", () => {
    const card = container(1, "<article.card>", box(16, 0, 216, 400));

    it("fails text that runs past its own box sideways, and names the box", () => {
      const issues = findLayoutIssues(
        snapshot({
          containers: [
            card,
            container(2, "<p#name>", box(16, 0, 216, 24), { next: 1 }),
          ],
          content: [text("<p#name>", [box(16, 0, 535, 24)], 2)],
        }),
      );

      expect(rules(issues)).toEqual(["content-overflow"]);
      expect(issues[0]?.message).toBe(
        "the text of <p#name> reaches 319 px past the right side of its box; let long words and URLs wrap (overflow-wrap: anywhere), truncate long names with an ellipsis, and give flex and grid children min-width: 0",
      );
    });

    it("measures the text of a link against the box that lays out its lines", () => {
      // <h3><a>name</a></h3>: the link is inline, so the heading is the box.
      const issues = findLayoutIssues(
        snapshot({
          containers: [
            card,
            container(2, "<h3>", box(16, 0, 216, 24), { next: 1 }),
          ],
          content: [text("<a>", [box(16, 0, 535, 24)], 2, 9)],
        }),
      );

      expect(issues[0]?.message).toMatch(
        /^the text of <a> reaches 319 px past the right side of <h3>;/,
      );
    });

    it("fails content that its box fits but an outer box doesn't", () => {
      // A fixed-height pill: the text fits its <p>, which is taller than the pill.
      const issues = findLayoutIssues(
        snapshot({
          containers: [
            container(1, "<div.pill>", box(16, 0, 156, 24)),
            container(2, "<p>", box(16, 0, 156, 121), { next: 1 }),
          ],
          content: [
            text("<p>", [box(16, 0, 150, 24), box(16, 97, 120, 121)], 2),
          ],
        }),
      );

      expect(issues).toEqual([
        {
          rule: "content-overflow",
          message:
            "the text of <p> reaches 97 px past the bottom of <div.pill>; use min-height instead of a fixed height",
        },
      ]);
    });

    it("fails a button pushed out of a flex row, and reports each box once", () => {
      const row = container(1, "<div.row>", box(16, 0, 276, 40));
      const issues = findLayoutIssues(
        snapshot({
          containers: [
            row,
            container(2, "<button>", box(436, 0, 470, 40), { next: 1 }),
          ],
          content: [
            text("<button>", [box(446, 8, 460, 32)], 2),
            {
              label: "<input#qty>",
              kind: "field",
              ownerId: 3,
              boxes: [box(300, 0, 400, 40)],
              containerId: 1,
            },
          ],
        }),
      );

      expect(rules(issues)).toEqual(["content-overflow"]);
      expect(issues[0]?.message).toContain(
        "the text of <button> reaches 184 px past the right side of <div.row>",
      );
    });

    it("fails text cut off by overflow: hidden unless the box truncates it on purpose", () => {
      const hidden = container(2, "<p>", box(16, 0, 216, 24), {
        next: 1,
        overflow: "clip",
      });
      const line = text("<p>", [box(16, 0, 535, 24)], 2);

      const issues = findLayoutIssues(
        snapshot({ containers: [card, hidden], content: [line] }),
      );
      expect(rules(issues)).toEqual(["clipped-content"]);
      expect(issues[0]?.message).toMatch(
        /^the text of <p> is cut off: it reaches 319 px past the right side of its box, which hides what overflows;/,
      );

      // truncate: an ellipsis, sideways only.
      const ellipsis = { ...hidden, truncates: { x: true, y: false } };
      expect(
        findLayoutIssues(
          snapshot({ containers: [card, ellipsis], content: [line] }),
        ),
      ).toEqual([]);
      const tall = text("<p>", [box(16, 0, 200, 24), box(16, 24, 200, 48)], 2);
      expect(
        rules(
          findLayoutIssues(
            snapshot({ containers: [card, ellipsis], content: [tall] }),
          ),
        ),
      ).toEqual(["clipped-content"]);

      // line-clamp: lines cut off downwards.
      const clamped = { ...hidden, truncates: { x: false, y: true } };
      expect(
        findLayoutIssues(
          snapshot({ containers: [card, clamped], content: [tall] }),
        ),
      ).toEqual([]);
    });

    it("applies an ellipsis only to the box's own lines", () => {
      // text-overflow on a box doesn't truncate the lines of a block inside it.
      const issues = findLayoutIssues(
        snapshot({
          containers: [
            container(1, "<div.truncate>", box(16, 0, 216, 24), {
              overflow: "clip",
              truncates: { x: true, y: false },
            }),
            container(2, "<p>", box(16, 0, 535, 24), { next: 1 }),
          ],
          content: [text("<p>", [box(16, 0, 535, 24)], 2)],
        }),
      );

      expect(rules(issues)).toEqual(["clipped-content"]);
    });

    it("passes content the reader can scroll to, and stops once it is hidden", () => {
      const scroller = container(2, "<div.scroller>", box(16, 0, 216, 400), {
        next: 1,
        overflow: "scroll",
      });
      const table = container(3, "<table>", box(16, 0, 1000, 40), { next: 2 });

      expect(
        findLayoutIssues(
          snapshot({
            containers: [card, scroller, table],
            content: [
              text("<td>", [box(16, 0, 200, 40)], 3),
              text("<td>", [box(900, 0, 1000, 40)], 3),
            ],
          }),
        ),
      ).toEqual([]);
    });

    it("lets pictures be cropped but not spill over", () => {
      const picture = {
        label: "<img.cover>",
        kind: "media" as const,
        ownerId: 5,
        boxes: [box(0, -20, 232, 180)],
        containerId: 2,
      };
      const cropped = container(2, "<div.frame>", box(16, 0, 216, 160), {
        next: 1,
        overflow: "clip",
      });

      expect(
        findLayoutIssues(
          snapshot({ containers: [card, cropped], content: [picture] }),
        ),
      ).toEqual([]);
      expect(
        rules(
          findLayoutIssues(
            snapshot({
              containers: [
                card,
                { ...cropped, overflow: { x: "visible", y: "visible" } },
              ],
              content: [picture],
            }),
          ),
        ),
      ).toEqual(["content-overflow"]);
    });

    it("checks a positioned box's content against it, and past it only for being cut off", () => {
      // A menu that hangs below its trigger's row (fine), inside a card that
      // hides overflow (cut off), or hidden there completely (on purpose).
      const menu = container(3, "<div.menu>", box(16, 40, 196, 120), {
        next: 2,
        placement: "positioned",
      });
      const row = container(2, "<div.row>", box(16, 0, 216, 40), { next: 1 });
      const items = text("<li>", [box(24, 48, 180, 112)], 3);

      expect(
        findLayoutIssues(
          snapshot({ containers: [card, row, menu], content: [items] }),
        ),
      ).toEqual([]);

      const short = container(1, "<article.card>", box(16, 0, 216, 60), {
        overflow: "clip",
      });
      const issues = findLayoutIssues(
        snapshot({ containers: [short, row, menu], content: [items] }),
      );
      expect(rules(issues)).toEqual(["clipped-content"]);
      expect(issues[0]?.message).toContain("past the bottom of <article.card>");

      const offscreen = text("<li>", [box(-300, 48, -100, 112)], 3);
      const parked = container(3, "<div.menu>", box(-310, 40, -90, 120), {
        next: 2,
        placement: "positioned",
      });
      expect(
        findLayoutIssues(
          snapshot({ containers: [short, row, parked], content: [offscreen] }),
        ),
      ).toEqual([]);
    });

    it("lets content reach past a box moved on purpose, such as a carousel track", () => {
      const viewport = container(1, "<div.carousel>", box(16, 0, 216, 100), {
        overflow: "clip",
      });
      const track = container(2, "<div.track>", box(-184, 0, 16, 100), {
        next: 1,
        placement: "transformed",
      });

      expect(
        findLayoutIssues(
          snapshot({
            containers: [viewport, track],
            content: [text("<p>", [box(216, 0, 416, 24)], 2, 7)],
          }),
        ),
      ).toEqual([]);
    });

    it("skips content in a box with no area (collapsed or visually hidden)", () => {
      expect(
        findLayoutIssues(
          snapshot({
            containers: [
              card,
              container(2, "<span.sr-only>", box(16, 0, 17, 1), {
                next: 1,
                overflow: "clip",
              }),
            ],
            content: [text("<span.sr-only>", [box(16, 0, 200, 24)], 2)],
          }),
        ),
      ).toEqual([]);
    });
  });

  it("fails a fixed or sticky element that declares no layer", () => {
    const issues = findLayoutIssues(
      snapshot({ unmarkedPinned: ["<nav.fixed>"] }),
    );

    expect(rules(issues)).toEqual(["unmarked-layer"]);
    expect(issues[0]?.message).toContain('data-layout="header"');
  });

  describe("header and sticky bars", () => {
    const header = layer(1, "header", box(0, 0, 320, 64), { pinned: TOP });
    const heading = atom('the text of <h1> "AI Market"', box(16, 48, 200, 88), {
      scrolled: 400,
    });

    it("fail when a fixed header covers the start of the page", () => {
      const issues = findLayoutIssues(
        snapshot({ layers: [header], atoms: [heading] }),
      );

      expect(rules(issues)).toEqual(["layer-covers-content"]);
      expect(issues[0]?.message).toContain("scrolled to the start");
    });

    it("pass when the page leaves room for the header", () => {
      const below = atom("the text of <h1>", box(16, 80, 200, 120), {
        scrolled: 400,
      });

      expect(
        findLayoutIssues(snapshot({ layers: [header], atoms: [below] })),
      ).toEqual([]);
    });

    it("pass when content scrolls under a top header later on", () => {
      // At the end of the page the heading has scrolled under the header;
      // that is what a sticky header does.
      const scrolledUnder = atom("the text of <p>", box(16, 100, 200, 120), {
        scrolled: 80,
      });

      expect(
        findLayoutIssues(
          snapshot({ layers: [header], atoms: [scrolledUnder] }),
        ),
      ).toEqual([]);
    });

    it("pass when a sticky table header below the fold sticks over scrolled rows", () => {
      // Sticky at the top, but placed low on the first screen: at the end of
      // the page it covers the rows it scrolled over, which is its job.
      const thead = layer(2, "sticky", box(0, 400, 320, 440), {
        position: "sticky",
        pinned: TOP,
        scrolled: 400,
      });
      const row = atom('the text of <td> "Item 28"', box(16, 440, 200, 460), {
        scrolled: 430,
      });

      expect(
        findLayoutIssues(
          snapshot({
            layers: [
              {
                ...thead,
                box: { start: thead.box.start, end: box(0, 0, 320, 40) },
              },
            ],
            atoms: [row],
          }),
        ),
      ).toEqual([]);
    });

    it("fail when a bottom bar covers the end of the page", () => {
      const bar = layer(2, "sticky", box(0, 496, 320, 568), { pinned: BOTTOM });
      // The last line: below the bar's top edge at the end of the page.
      const lastLine = atom(
        '<button> "Report this listing"',
        box(16, 900, 200, 940),
        {
          scrolled: 400,
          interactive: true,
        },
      );

      expect(
        rules(findLayoutIssues(snapshot({ layers: [bar], atoms: [lastLine] }))),
      ).toEqual(["layer-covers-content"]);
    });

    it("pass when the page has bottom padding for the bar", () => {
      const bar = layer(2, "sticky", box(0, 496, 320, 568));
      const lastLine = atom("<p>", box(16, 840, 200, 880), { scrolled: 400 });

      expect(
        findLayoutIssues(snapshot({ layers: [bar], atoms: [lastLine] })),
      ).toEqual([]);
    });

    it("leave content inside the layer itself alone", () => {
      const logo = atom('<a> "AI Market"', box(16, 16, 120, 48), {
        layerId: 1,
      });

      expect(
        findLayoutIssues(snapshot({ layers: [header], atoms: [logo] })),
      ).toEqual([]);
    });
  });

  it("fails a toast on top of the bottom bar, and the header on top of a sticky bar", () => {
    const issues = findLayoutIssues(
      snapshot({
        layers: [
          layer(1, "header", box(0, 0, 320, 64)),
          layer(2, "sticky", box(0, 496, 320, 568)),
          layer(3, "toast", box(16, 480, 304, 540)),
          layer(4, "sticky", box(0, 48, 320, 96)),
        ],
      }),
    );

    expect(rules(issues)).toEqual(["layers-overlap", "layers-overlap"]);
    expect(issues.map((issue) => issue.message).join("\n")).toMatch(
      /<div#header> and <div#sticky> overlap[\s\S]*<div#sticky> and <div#toast> overlap/,
    );
  });

  describe("dialogs", () => {
    const header = layer(1, "header", box(0, 0, 320, 64));

    it("pass when a full-screen sheet covers the page and the header", () => {
      const sheet = layer(2, "dialog", box(0, 0, 320, 568));

      expect(
        findLayoutIssues(
          snapshot({
            layers: [header, sheet],
            dialogPaint: [{ dialogId: 2, layerId: 1, dialogOnTop: true }],
          }),
        ),
      ).toEqual([]);
    });

    it("fail when the header shows on top of a dialog", () => {
      const sheet = layer(2, "dialog", box(0, 0, 320, 568));
      const issues = findLayoutIssues(
        snapshot({
          layers: [header, sheet],
          dialogPaint: [{ dialogId: 2, layerId: 1, dialogOnTop: false }],
        }),
      );

      expect(rules(issues)).toEqual(["dialog-covered"]);
    });

    it("fail when a dialog doesn't fit the screen", () => {
      const tall = layer(2, "dialog", box(16, 40, 304, 700));

      expect(rules(findLayoutIssues(snapshot({ layers: [tall] })))).toEqual([
        "dialog-outside-viewport",
      ]);
    });

    it("fail when a toast covers a dialog's button", () => {
      const sheet = layer(2, "dialog", box(0, 0, 320, 568));
      const toast = layer(3, "toast", box(16, 500, 304, 556));
      const save = atom('<button> "Save"', box(16, 512, 304, 556), {
        interactive: true,
        layerId: 2,
      });
      const issues = findLayoutIssues(
        snapshot({ layers: [sheet, toast], atoms: [save] }),
      );

      expect(rules(issues)).toEqual(["toast-covers-control"]);
    });
  });

  describe("toasts over the page", () => {
    // Top right on a laptop, as docs/UI.md places toasts.
    const toast = layer(3, "toast", box(900, 80, 1264, 160), { pinned: TOP });
    const laptop = {
      viewportWidth: 1280,
      viewportHeight: 800,
      deviceWidth: 1280,
    };

    it("fail when a toast covers a form's submit button where it is pinned", () => {
      const pay = atom('<button> "Pay $99,999.99"', box(1000, 100, 1200, 140), {
        interactive: true,
        submit: true,
        scrolled: 400,
      });
      const issues = findLayoutIssues(
        snapshot({ ...laptop, layers: [toast], atoms: [pay] }),
      );

      expect(issues).toEqual([
        {
          rule: "toast-covers-control",
          message:
            '<div#toast> covers <button> "Pay $99,999.99" with the page scrolled to the start; toasts never cover a submit button or a dialog\'s controls',
        },
      ]);
    });

    it("pass over other page controls, and where the toast isn't", () => {
      const link = atom('<a> "Seller"', box(1000, 100, 1200, 140), {
        interactive: true,
      });
      // At the start the button is lower down; it reaches the toast only
      // at the end of the page, where a top toast isn't checked.
      const pay = atom('<button> "Pay"', box(1000, 500, 1200, 540), {
        interactive: true,
        submit: true,
        scrolled: 400,
      });

      expect(
        findLayoutIssues(
          snapshot({ ...laptop, layers: [toast], atoms: [link, pay] }),
        ),
      ).toEqual([]);
    });
  });
});

describe("formatLayoutReport", () => {
  it("lists issues by rule and caps each rule", () => {
    const issues = [
      ...Array.from({ length: 12 }, (_, index) => ({
        rule: "element-overflow" as const,
        message: `element ${index}`,
      })),
      { rule: "page-overflow" as const, message: "too wide" },
    ];

    const report = formatLayoutReport(issues, "on / at 320 × 568 px", 10);

    expect(report.split("\n")).toEqual([
      "Layout check failed on / at 320 × 568 px:",
      ...Array.from(
        { length: 10 },
        (_, index) => `  - [element-overflow] element ${index}`,
      ),
      "  - [element-overflow] and 2 more",
      "  - [page-overflow] too wide",
    ]);
  });
});
