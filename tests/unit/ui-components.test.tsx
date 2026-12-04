import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Avatar } from "@/components/ui/avatar";
import { Badge, BADGE_TONE_CLASSES, BADGE_TONES } from "@/components/ui/badge";
import {
  Banner,
  BANNER_TONE_CLASSES,
  BANNER_TONES,
} from "@/components/ui/banner";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import {
  BUTTON_SIZE_CLASSES,
  BUTTON_SIZES,
  BUTTON_VARIANT_CLASSES,
  BUTTON_VARIANTS,
  buttonClassName,
} from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { Dialog, MODAL_PANEL_CLASSES } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuItem,
  MENU_ITEM_TONE_CLASSES,
  MENU_ITEM_TONES,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import {
  IconButton,
  ICON_BUTTON_SIZE_CLASSES,
} from "@/components/ui/icon-button";
import { CloseIcon } from "@/components/ui/icons";
import { Link } from "@/components/ui/link";
import { FLOATING_LAYER_STYLE } from "@/components/ui/overlay-layer";
import { Popover } from "@/components/ui/popover";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import {
  ToastRegion,
  TOAST_REGION_CLASSES,
  TOAST_TONE_CLASSES,
} from "@/components/ui/toast";
import { TOAST_TONES, ToastQueue } from "@/components/ui/toast-queue";
import { Tooltip } from "@/components/ui/tooltip";
import { CONTRAST_REQUIREMENTS } from "@/lib/design-tokens";

// The UI primitives (P0-12a, D-027): their variant classes, the props they
// insist on, and the markup screen readers get. Rendered to HTML on the
// server, as Next.js first renders them; behavior in the browser (presses,
// focus, axe, layout) is tested on /dev/ui by tests/dev-ui.

const UI_FOLDER = path.resolve(import.meta.dirname, "../../src/components/ui");
const UI_FILES = readdirSync(UI_FOLDER).filter((file) => /\.tsx?$/.test(file));

function source(file: string): string {
  return readFileSync(path.join(UI_FOLDER, file), "utf8");
}

/** The code without comments, which may mention words like "right-to-left". */
function code(file: string): string {
  return source(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

function render(element: ReactElement): string {
  return renderToStaticMarkup(element);
}

/** The `text-…` and `bg-…` color utilities of a class list, without variants such as `data-hovered:`. */
function colors(classes: string) {
  const plain = classes.split(/\s+/).filter((name) => !name.includes(":"));
  const pick = (prefix: string) =>
    plain
      .filter((name) => name.startsWith(prefix))
      .map((name) => `--color-${name.slice(prefix.length)}`)
      .filter(
        (name) =>
          !/--color-(xs|sm|base|lg|xl|2xl|start|end|center)$/.test(name),
      );
  return { text: pick("text-"), background: pick("bg-") };
}

/** Whether the contrast checks in src/lib/design-tokens.ts cover this pair (contrast is symmetric). */
function isCheckedPair(foreground: string, background: string): boolean {
  return CONTRAST_REQUIREMENTS.some(
    (pair) =>
      pair.minimum >= 4.5 &&
      ((pair.foreground === foreground && pair.background === background) ||
        (pair.foreground === background && pair.background === foreground)),
  );
}

describe("UI component source rules", () => {
  it("covers every component file", () => {
    expect(UI_FILES).toEqual(
      expect.arrayContaining([
        "avatar.tsx",
        "badge.tsx",
        "banner.tsx",
        "breadcrumbs.tsx",
        "button.tsx",
        "card.tsx",
        "dialog.tsx",
        "dropdown-menu.tsx",
        "empty-state.tsx",
        "icon-button.tsx",
        "link.tsx",
        "overlay-layer.ts",
        "popover.tsx",
        "progress-bar.tsx",
        "sheet.tsx",
        "skeleton.tsx",
        "spinner.tsx",
        "toast-queue.ts",
        "toast.tsx",
        "tooltip.tsx",
      ]),
    );
  });

  it.each(UI_FILES)(
    "%s marks itself as a client file only if it uses React Aria",
    (file) => {
      const contents = source(file);
      const isClient = contents.startsWith('"use client";');
      expect(isClient, file).toBe(
        contents.includes('from "react-aria-components'),
      );
    },
  );

  it.each(UI_FILES)("%s hard-codes no visible or accessible text", (file) => {
    const text = code(file);
    // Text inside JSX, such as <span>Close</span> or <h2>Hi {name}</h2>:
    // words after a tag's `>` (not an arrow's `=>`) that run up to the next
    // tag or expression.
    expect(
      text.match(/(?<!=)>\s*[A-Za-z][A-Za-z ,.'!?]*\s*(?=<|\{)/g),
      file,
    ).toBeNull();
    // Accessible names and alternative text as string literals.
    expect(
      text.match(/\b(?:aria-label|alt|title|placeholder)=["'][^"']+["']/g),
      file,
    ).toBeNull();
  });

  it.each(UI_FILES)("%s uses only token classes", (file) => {
    const classes = code(file);
    // Physical left and right (logical properties only), raw z-index
    // values, fractional spacing steps and the non-text accent as text.
    const forbidden = [
      /(?<![\w-])-?(?:ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|scroll-ml|scroll-mr|scroll-pl|scroll-pr)-[\w./[\]-]+/g,
      /(?<![\w-])(?:text-left|text-right|float-left|float-right)(?![\w-])/g,
      // Physical corners, such as `rounded-t` (top left and top right).
      /(?<![\w-])rounded-(?:t|b|l|r|tl|tr|bl|br)(?:-[\w./[\]-]+)?(?![\w-])/g,
      /(?<![\w-])-?z-(?:\d+|\[)/g,
      /(?<![\w-])-?(?:[mp][xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|bottom|start|end|size|[wh]|min-[wh]|max-[wh])-\d+\.\d+/g,
      /(?<![\w-])text-accent(?![\w-])/g,
    ];
    for (const pattern of forbidden) {
      expect(classes.match(pattern), `${file}: ${pattern}`).toBeNull();
    }
  });
});

describe("variant classes", () => {
  it("give every Button variant and size its classes", () => {
    expect(Object.keys(BUTTON_VARIANT_CLASSES)).toEqual([...BUTTON_VARIANTS]);
    expect(Object.keys(BUTTON_SIZE_CLASSES)).toEqual([...BUTTON_SIZES]);
    expect(Object.keys(ICON_BUTTON_SIZE_CLASSES)).toEqual([...BUTTON_SIZES]);
    for (const variant of BUTTON_VARIANTS) {
      for (const size of BUTTON_SIZES) {
        const classes = buttonClassName({ variant, size });
        expect(classes).toContain(BUTTON_VARIANT_CLASSES[variant]);
        expect(classes).toContain(BUTTON_SIZE_CLASSES[size]);
      }
    }
  });

  it("put Button text only on backgrounds it is contrast-checked against", () => {
    for (const variant of BUTTON_VARIANTS) {
      const { text, background } = colors(BUTTON_VARIANT_CLASSES[variant]);
      expect(text, variant).toHaveLength(1);
      const [foreground] = text;
      // A transparent button shows the canvas or a surface behind it.
      const behind = background.includes("--color-transparent")
        ? ["--color-canvas", "--color-surface"]
        : background;
      for (const color of behind) {
        expect(
          isCheckedPair(foreground ?? "", color),
          `${variant}: ${foreground} on ${color}`,
        ).toBe(true);
      }
    }
  });

  it("make buttons at least 44 px on touch screens and 32 px elsewhere", () => {
    const minimum = (classes: string, prefix: string) =>
      Math.max(
        0,
        ...[
          ...classes.matchAll(new RegExp(`(?:^|\\s)${prefix}-(\\d+)`, "g")),
        ].map(([, steps]) => Number(steps) * 4),
      );
    for (const size of BUTTON_SIZES) {
      for (const classes of [
        BUTTON_SIZE_CLASSES[size],
        ICON_BUTTON_SIZE_CLASSES[size],
      ]) {
        const height = Math.max(
          minimum(classes, "min-h"),
          minimum(classes, "size"),
        );
        expect(height, `${size}: ${classes}`).toBeGreaterThanOrEqual(32);
        const touch = Math.max(
          height,
          minimum(classes, "pointer-coarse:min-h"),
        );
        expect(touch, `${size} on touch: ${classes}`).toBeGreaterThanOrEqual(
          44,
        );
      }
    }
  });

  it("put Badge text only on backgrounds it is contrast-checked against", () => {
    expect(Object.keys(BADGE_TONE_CLASSES)).toEqual([...BADGE_TONES]);
    for (const tone of BADGE_TONES) {
      const { text, background } = colors(BADGE_TONE_CLASSES[tone]);
      expect(text, tone).toHaveLength(1);
      expect(background, tone).toHaveLength(1);
      expect(isCheckedPair(text[0] ?? "", background[0] ?? ""), tone).toBe(
        true,
      );
    }
  });

  it("put Banner text, links and icons only on checked backgrounds", () => {
    expect(Object.keys(BANNER_TONE_CLASSES)).toEqual([...BANNER_TONES]);
    for (const tone of BANNER_TONES) {
      const [background] = colors(BANNER_TONE_CLASSES[tone].box).background;
      const [icon] = colors(BANNER_TONE_CLASSES[tone].icon).text;
      for (const foreground of ["--color-fg", "--color-link", icon]) {
        expect(
          isCheckedPair(foreground ?? "", background ?? ""),
          `${tone}: ${foreground}`,
        ).toBe(true);
      }
    }
  });
});

describe("Button", () => {
  it("renders a button with its label, never as a submit button by default", () => {
    const html = render(<Button>Save draft</Button>);
    expect(html).toMatch(/^<button[^>]*type="button"/);
    expect(html).toContain("Save draft");
    expect(html).not.toContain("progressbar");
  });

  it("shows a named progress bar while loading and stays focusable but disabled to presses", () => {
    const html = render(
      <Button loading loadingLabel="Saving" type="submit">
        Save
      </Button>,
    );
    expect(html).toMatch(
      /role="progressbar"[^>]*aria-label="Saving"|aria-label="Saving"[^>]*role="progressbar"/,
    );
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('data-pending="true"');
    // A pending submit button can't submit its form on Enter in a field.
    expect(html).toMatch(/^<button[^>]*type="button"/);
    expect(html).not.toMatch(/^<button[^>]*\sdisabled=""/);
  });

  it("refuses to load without something to announce", () => {
    expect(() =>
      render(
        <Button loading loadingLabel=" ">
          Save
        </Button>,
      ),
    ).toThrow(/loadingLabel is empty/);
  });

  it("puts the icon before or after the label", () => {
    const start = render(<Button icon={<CloseIcon />}>Close</Button>);
    const end = render(
      <Button icon={<CloseIcon />} iconPosition="end">
        Close
      </Button>,
    );
    expect(start.indexOf("<svg")).toBeLessThan(start.indexOf("Close"));
    expect(end.indexOf("<svg")).toBeGreaterThan(end.indexOf("Close"));
  });
});

describe("IconButton", () => {
  it("is named by its aria-label and hides its icon", () => {
    const html = render(<IconButton aria-label="Close" icon={<CloseIcon />} />);
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("throws without a name", () => {
    expect(() =>
      render(<IconButton aria-label="" icon={<CloseIcon />} />),
    ).toThrow(/IconButton aria-label is empty/);
  });
});

describe("Link", () => {
  it("links inside the site in the same tab", () => {
    const html = render(<Link href="/library">Library</Link>);
    expect(html).toMatch(/^<a[^>]*href="\/library"/);
    expect(html).not.toContain("target=");
  });

  it("opens another site in a new tab, with an icon and the hint for screen readers", () => {
    const html = render(
      <Link
        href="https://example.com"
        external
        newTabHint="(opens in a new tab)"
      >
        Docs
      </Link>,
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).toMatch(
      /<span class="sr-only"> \(opens in a new tab\)<\/span>/,
    );
  });

  it("throws on an external link without a hint", () => {
    expect(() =>
      render(
        <Link href="https://example.com" external newTabHint="">
          Docs
        </Link>,
      ),
    ).toThrow(/newTabHint is empty/);
  });
});

describe("Breadcrumbs", () => {
  const html = render(
    <Breadcrumbs
      label="Breadcrumb"
      items={[
        { label: "Home", href: "/" },
        { label: "AI agents", href: "/d/ai-agents" },
        { label: "Support bot" },
      ]}
    />,
  );

  it("is a named navigation landmark with an ordered list", () => {
    expect(html).toMatch(/^<nav aria-label="Breadcrumb"[^>]*><ol/);
    expect(html.match(/<li/g)).toHaveLength(3);
  });

  it("links every crumb but the last, which is the current page", () => {
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/d/ai-agents"');
    expect(html).toMatch(/<span aria-current="page"[^>]*>Support bot<\/span>/);
    expect(html.match(/<a /g)).toHaveLength(2);
  });

  it("adds no text of its own, such as a default list label", () => {
    expect(html.match(/aria-label=/g)).toHaveLength(1);
  });
});

describe("ProgressBar", () => {
  it("has the progressbar role, its visible label and its value", () => {
    const html = render(<ProgressBar label="Uploading files" value={40} />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="40"');
    expect(html).toContain("Uploading files");
    expect(html).toContain("inline-size:40%");
  });

  it("shows a value label instead of the percentage", () => {
    const html = render(
      <ProgressBar
        label="Uploading"
        value={3}
        maxValue={5}
        valueLabel="3 of 5 files"
      />,
    );
    expect(html).toContain('aria-valuetext="3 of 5 files"');
    expect(html).toContain(">3 of 5 files<");
  });

  it("is indeterminate without a value", () => {
    const html = render(<ProgressBar label="Scanning" />);
    expect(html).not.toContain("aria-valuenow");
    expect(html).toContain("animate-pulse");
  });
});

describe("Avatar", () => {
  it("shows initials as one image named with the full name", () => {
    const html = render(<Avatar name="Ada Lovelace" />);
    expect(html).toMatch(
      /role="img"[^>]*aria-label="Ada Lovelace"|aria-label="Ada Lovelace"[^>]*role="img"/,
    );
    expect(html).toContain(">AL</span>");
  });

  it("is hidden from screen readers when the name is shown beside it", () => {
    const html = render(<Avatar name="Ada Lovelace" decorative />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("aria-label");
    const picture = render(
      <Avatar name="Ada Lovelace" src="/ada.png" decorative />,
    );
    expect(picture).toContain('alt=""');
  });

  it("shows a picture at a fixed size with the name as its text alternative", () => {
    const html = render(
      <Avatar name="Ada Lovelace" src="/ada.png" size="lg" />,
    );
    expect(html).toContain('alt="Ada Lovelace"');
    expect(html).toContain('width="64"');
    expect(html).toContain('height="64"');
  });

  it("throws without a name", () => {
    expect(() => render(<Avatar name=" " />)).toThrow(/Avatar name is empty/);
  });
});

describe("Spinner", () => {
  it("announces its label politely", () => {
    const html = render(<Spinner label="Loading results" />);
    expect(html).toMatch(/^<span role="status"/);
    expect(html).toContain('<span class="sr-only">Loading results</span>');
  });

  it("says nothing when decorative", () => {
    const html = render(<Spinner decorative />);
    expect(html).not.toContain("role=");
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
});

describe("Badge, Card, Banner, EmptyState and Skeleton", () => {
  it("Badge renders its tone's classes around the label", () => {
    const html = render(<Badge tone="warning">Review</Badge>);
    expect(html).toContain(BADGE_TONE_CLASSES.warning);
    expect(html).toContain(">Review</span>");
  });

  it("Card renders the element asked for", () => {
    expect(render(<Card as="article">x</Card>)).toMatch(/^<article /);
    expect(render(<Card>x</Card>)).toMatch(/^<div /);
  });

  it("Banner announces only when asked, at once for warnings and errors", () => {
    expect(render(<Banner>Saved</Banner>)).not.toContain("role=");
    expect(render(<Banner announce>Saved</Banner>)).toContain('role="status"');
    expect(
      render(
        <Banner announce tone="danger">
          Failed
        </Banner>,
      ),
    ).toContain('role="alert"');
    expect(
      render(
        <Banner announce tone="warning">
          Paused
        </Banner>,
      ),
    ).toContain('role="alert"');
  });

  it("EmptyState uses the heading level that fits the page", () => {
    expect(render(<EmptyState title="No listings yet" />)).toContain("<h2");
    expect(
      render(<EmptyState headingLevel={3} title="No listings yet" />),
    ).toContain("<h3");
  });

  it("Skeleton is hidden from screen readers and draws whole 24 px lines", () => {
    const html = render(<Skeleton shape="text" lines={4} />);
    expect(html).toMatch(/^<div aria-hidden="true"/);
    expect(html.match(/class="py-1"/g)).toHaveLength(4);
    expect(
      render(<Skeleton shape="text" lines={0} />).match(/py-1/g),
    ).toHaveLength(1);
    expect(render(<Skeleton shape="circle" size="lg" />)).toContain("size-16");
  });
});

describe("overlays", () => {
  const closeLabel = "Close";
  const trigger = <Button>Open</Button>;

  it("put menu item text only on backgrounds it is contrast-checked against", () => {
    expect(Object.keys(MENU_ITEM_TONE_CLASSES)).toEqual([...MENU_ITEM_TONES]);
    for (const tone of MENU_ITEM_TONES) {
      const [foreground] = colors(MENU_ITEM_TONE_CLASSES[tone]).text;
      // The menu's canvas, and the surface behind the focused item.
      for (const background of ["--color-canvas", "--color-surface"]) {
        expect(
          isCheckedPair(foreground ?? "", background),
          `${tone} on ${background}`,
        ).toBe(true);
      }
    }
  });

  it("put toast icons only on the canvas they are contrast-checked against", () => {
    expect(Object.keys(TOAST_TONE_CLASSES)).toEqual([...TOAST_TONES]);
    for (const tone of TOAST_TONES) {
      const [icon] = colors(TOAST_TONE_CLASSES[tone]).text;
      expect(isCheckedPair(icon ?? "", "--color-canvas"), tone).toBe(true);
    }
  });

  it("make menu items at least 40 px tall, and 44 px on touch screens", () => {
    const html = render(
      <DropdownMenu trigger={trigger}>
        <DropdownMenuItem id="edit">Edit</DropdownMenuItem>
      </DropdownMenu>,
    );
    // Closed, the menu renders only its button; the item classes are in
    // the source, checked here as the layout check can't see a closed menu.
    expect(html).not.toContain('role="menu"');
    const itemClasses = code("dropdown-menu.tsx");
    expect(itemClasses).toMatch(/(?:^|[\s"])min-h-10\s/);
    expect(itemClasses).toMatch(/\spointer-coarse:min-h-11\s/);
  });

  it("put every layer on the z-index scale", () => {
    expect(FLOATING_LAYER_STYLE.zIndex).toBe("var(--z-index-dropdown)");
    expect(TOAST_REGION_CLASSES).toMatch(/(?:^|\s)z-toast(?:\s|$)/);
    const dialog = code("dialog.tsx");
    expect(dialog).toMatch(/\sz-overlay\s/);
    expect(dialog).toMatch(/\sz-dialog\s/);
  });

  it("keep Dialog and Sheet panels clear of the toasts' band", () => {
    for (const classes of Object.values(MODAL_PANEL_CLASSES)) {
      expect(classes).toContain("var(--toast-space-block-start,0px)");
      expect(classes).toContain("var(--toast-space-block-end,0px)");
    }
  });

  it("render only their button while closed", () => {
    const cases: [string, ReactElement][] = [
      [
        "Dialog",
        <Dialog
          key="dialog"
          trigger={trigger}
          title="Rename"
          closeLabel={closeLabel}
        />,
      ],
      [
        "Sheet",
        <Sheet
          key="sheet"
          trigger={trigger}
          title="Filters"
          closeLabel={closeLabel}
        />,
      ],
      [
        "Popover",
        <Popover key="popover" trigger={trigger} title="Medium risk">
          <p>Details</p>
        </Popover>,
      ],
      [
        "DropdownMenu",
        <DropdownMenu key="menu" trigger={trigger}>
          <DropdownMenuItem id="edit">Edit</DropdownMenuItem>
        </DropdownMenu>,
      ],
      [
        "Tooltip",
        <Tooltip key="tooltip" text="Adds it to a collection">
          {trigger}
        </Tooltip>,
      ],
    ];
    for (const [name, element] of cases) {
      const html = render(element);
      expect(html, name).toMatch(/^<button[^>]*>/);
      expect(html.match(/<button/g), name).toHaveLength(1);
      expect(html, name).not.toMatch(/role="(?:dialog|menu|tooltip)"/);
      expect(html, name).not.toContain("data-layout");
    }
  });

  it("tell screen readers that the menu button opens a menu", () => {
    const html = render(
      <DropdownMenu trigger={trigger}>
        <DropdownMenuItem id="edit">Edit</DropdownMenuItem>
      </DropdownMenu>,
    );
    expect(html).toContain('aria-haspopup="true"');
    expect(html).toContain('aria-expanded="false"');
  });

  it("render no toast region while no toast shows", () => {
    expect(
      render(
        <ToastRegion
          queue={new ToastQueue()}
          label="Notifications"
          closeLabel="Dismiss"
        />,
      ),
    ).toBe("");
  });

  it("throw on empty text even while closed", () => {
    const failures: [ReactElement, RegExp][] = [
      [
        <Dialog key="1" trigger={trigger} title=" " closeLabel={closeLabel} />,
        /Dialog title is empty/,
      ],
      [
        <Dialog key="2" trigger={trigger} title="Rename" closeLabel="" />,
        /Dialog closeLabel is empty/,
      ],
      [
        <Dialog
          key="3"
          trigger={trigger}
          title="Rename"
          description=" "
          closeLabel={closeLabel}
        />,
        /Dialog description is empty/,
      ],
      [
        <Dialog
          key="alert"
          role="alertdialog"
          trigger={trigger}
          title="Delete this listing?"
          closeLabel={closeLabel}
        />,
        /alert Dialog needs a description/,
      ],
      [
        <Sheet key="4" trigger={trigger} title="" closeLabel={closeLabel} />,
        /Sheet title is empty/,
      ],
      [
        <Popover key="5" trigger={trigger} title=" ">
          <p>Details</p>
        </Popover>,
        /Popover title is empty/,
      ],
      [
        <Tooltip key="7" text="">
          {trigger}
        </Tooltip>,
        /Tooltip text is empty/,
      ],
      [
        <ToastRegion
          key="8"
          queue={new ToastQueue()}
          label=" "
          closeLabel="Dismiss"
        />,
        /ToastRegion label is empty/,
      ],
      [
        <ToastRegion
          key="9"
          queue={new ToastQueue()}
          label="Notifications"
          closeLabel=""
        />,
        /ToastRegion closeLabel is empty/,
      ],
    ];
    for (const [element, message] of failures) {
      expect(() => render(element)).toThrow(message);
    }
  });
});
