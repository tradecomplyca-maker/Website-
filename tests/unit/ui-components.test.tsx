import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Accordion } from "@/components/ui/accordion";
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
import { Checkbox, CHECKBOX_BOX_CLASSES } from "@/components/ui/checkbox";
import { CodeBlock } from "@/components/ui/code-block";
import { Combobox } from "@/components/ui/combobox";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, MODAL_PANEL_CLASSES } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuItem,
  MENU_ITEM_TONE_CLASSES,
  MENU_ITEM_TONES,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import {
  FIELD_CONTROL_CLASSES,
  FIELD_ERROR_CLASSES,
  FIELD_HINT_CLASSES,
  FIELD_LABEL_CLASSES,
  LIST_OPTION_CLASSES,
  LIST_POPOVER_CLASSES,
} from "@/components/ui/field-styles";
import { FileUpload, type FileUploadProps } from "@/components/ui/file-upload";
import {
  IconButton,
  ICON_BUTTON_SIZE_CLASSES,
} from "@/components/ui/icon-button";
import { CloseIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import { FLOATING_LAYER_STYLE } from "@/components/ui/overlay-layer";
import { Popover } from "@/components/ui/popover";
import { ProgressBar } from "@/components/ui/progress-bar";
import { RadioGroup } from "@/components/ui/radio-group";
import { Scroller } from "@/components/ui/scroller";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import {
  Stepper,
  STEP_LABEL_CLASSES,
  STEP_MARKER_CLASSES,
  STEP_STATUSES,
  stepStatus,
} from "@/components/ui/stepper";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TAB_CLASSES } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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
        "accordion.tsx",
        "checkbox.tsx",
        "code-block.tsx",
        "combobox.tsx",
        "copy-button.tsx",
        "dialog.tsx",
        "dropdown-menu.tsx",
        "empty-state.tsx",
        "field-styles.ts",
        "file-upload.tsx",
        "form-field.tsx",
        "icon-button.tsx",
        "input.tsx",
        "link.tsx",
        "overlay-layer.ts",
        "popover.tsx",
        "progress-bar.tsx",
        "radio-group.tsx",
        "scroller.tsx",
        "select.tsx",
        "sheet.tsx",
        "skeleton.tsx",
        "slider.tsx",
        "spinner.tsx",
        "stepper.tsx",
        "switch.tsx",
        "table.tsx",
        "tabs.tsx",
        "textarea.tsx",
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

  it.each(UI_FILES)(
    "%s puts every React Aria popover and tooltip on the dropdown layer, in the dialog's panel when inside one",
    (file) => {
      // Each opening tag, up to its closing `>` (no attribute holds one).
      const layers =
        code(file).match(/<(?:Aria)?(?:Popover|Tooltip)(?=[\s>])[^>]*>/g) ?? [];
      const floating = [
        "combobox.tsx",
        "dropdown-menu.tsx",
        "popover.tsx",
        "select.tsx",
        "tooltip.tsx",
      ];
      expect(layers.length > 0, file).toBe(floating.includes(file));
      for (const tag of layers) {
        expect(tag, file).toContain("style={FLOATING_LAYER_STYLE}");
        expect(tag, file).toMatch(/\bUNSTABLE_portalContainer=\{/);
      }
    },
  );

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

/** The opening tag of the first element matching `pattern`, such as `/<input[^>]*>/`. */
function tag(html: string, pattern: RegExp): string {
  const match = pattern.exec(html);
  if (match === null) throw new Error(`No element matches ${pattern}`);
  return match[0];
}

function attribute(openingTag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(openingTag)?.[1];
}

/** The text inside the element with this id, without its tags. */
function textOf(html: string, id: string): string {
  const at = html.indexOf(`id="${id}"`);
  if (at === -1) throw new Error(`No element has the id ${id}`);
  const start = html.lastIndexOf("<", at);
  const name = /^<([a-z]+)/.exec(html.slice(start))?.[1] ?? "";
  let depth = 0;
  const pattern = new RegExp(`<(/?)${name}[\\s>]`, "g");
  pattern.lastIndex = start;
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    depth += match[1] === "/" ? -1 : 1;
    if (depth === 0) {
      return html
        .slice(start, match.index)
        .replace(/<[^>]*>/g, "")
        .trim();
    }
  }
  throw new Error(`The element with the id ${id} is not closed`);
}

/**
 * The ids in one of a control's ID-reference attributes. On the server,
 * React Aria also lists the ids of help text and errors a field might show,
 * and drops the missing ones once the page runs (tests/dev-ui checks the
 * running page), so only ids that are in the markup count here.
 */
function references(html: string, control: RegExp, name: string): string[] {
  const ids = attribute(tag(html, control), name) ?? "";
  return ids
    .split(" ")
    .filter((id) => id !== "" && html.includes(`id="${id}"`));
}

/** The texts of the elements a control's `aria-describedby` points to, in order. */
function descriptions(html: string, control: RegExp): string[] {
  return references(html, control, "aria-describedby").map((id) =>
    textOf(html, id),
  );
}

/** The control's accessible name from `aria-labelledby`; an id of the control itself reads its `aria-label`. */
function labelOf(html: string, control: RegExp): string {
  const self = tag(html, control);
  return references(html, control, "aria-labelledby")
    .map((id) =>
      attribute(self, "id") === id
        ? (attribute(self, "aria-label") ?? "")
        : textOf(html, id),
    )
    .join(" ");
}

const LICENSES = [
  { id: "mit", label: "MIT" },
  { id: "apache-2", label: "Apache 2.0" },
];

const UPLOAD_PROPS: FileUploadProps = {
  label: "Files",
  instructions: "Drag files here, or",
  chooseLabel: "Choose files",
  dropLabel: "Drop files",
  limits: "ZIP, up to 500 MB each",
  rejectionMessage: ({ fileName }) => `${fileName} can't be added.`,
  fileListLabel: "Added files",
  removeLabel: (fileName) => `Remove ${fileName}`,
  accept: [".zip"],
  maxFileSize: 500_000_000,
  files: [],
};

describe("form field classes", () => {
  it("put field text only on backgrounds it is contrast-checked against", () => {
    for (const classes of [
      FIELD_LABEL_CLASSES,
      FIELD_HINT_CLASSES,
      FIELD_ERROR_CLASSES,
      FIELD_CONTROL_CLASSES,
      LIST_OPTION_CLASSES,
    ]) {
      const [foreground] = colors(classes).text;
      for (const background of ["--color-canvas", "--color-surface"]) {
        expect(
          isCheckedPair(foreground ?? "", background),
          `${foreground} on ${background}`,
        ).toBe(true);
      }
    }
    // A checked box's mark is accent-fg on the accent.
    expect(colors(CHECKBOX_BOX_CLASSES).text).toEqual(["--color-accent-fg"]);
    expect(colors(LIST_POPOVER_CLASSES).background).toEqual(["--color-canvas"]);
  });

  it("draw control edges in border-strong, checked at 3:1, and errors in danger-fg", () => {
    expect(FIELD_CONTROL_CLASSES).toContain("border-border-strong");
    expect(FIELD_CONTROL_CLASSES).toContain("data-invalid:border-danger-fg");
    expect(CHECKBOX_BOX_CLASSES).toContain("border-border-strong");
    expect(CHECKBOX_BOX_CLASSES).toContain(
      "group-data-invalid:border-danger-fg",
    );
  });

  it("make text controls and list options at least 40 px, and 44 px on touch screens", () => {
    for (const classes of [FIELD_CONTROL_CLASSES, LIST_OPTION_CLASSES]) {
      expect(classes).toMatch(/(?:^|\s)min-h-10(?:\s|$)/);
      expect(classes).toMatch(/(?:^|\s)pointer-coarse:min-h-11(?:\s|$)/);
    }
  });

  it("keep 16 px text in text controls, so phones don't zoom in on focus", () => {
    expect(FIELD_CONTROL_CLASSES).toMatch(/(?:^|\s)text-base(?:\s|$)/);
  });
});

describe("Input and Textarea", () => {
  it("label the field and tie the help text, the error and the count to it, in that order", () => {
    const html = render(
      <Input
        label="Listing name"
        description="Shown on the listing card."
        errorMessage="That name is taken."
        characterCount={(count) => `${count} of 60 characters`}
        defaultValue="Invoice parser"
      />,
    );
    const input = /<input[^>]*>/;
    expect(labelOf(html, input)).toBe("Listing name");
    expect(descriptions(html, input)).toEqual([
      "Shown on the listing card.",
      "That name is taken.",
      "14 of 60 characters",
    ]);
    expect(attribute(tag(html, input), "aria-invalid")).toBe("true");
    // The error has an icon, not only a color.
    expect(html).toMatch(/text-danger-fg[^"]*"[^>]*><span[^>]*><svg/);
    // The label sits above the field.
    expect(html.indexOf("Listing name")).toBeLessThan(html.indexOf("<input"));
  });

  it("show no error and no aria-invalid until there is one", () => {
    const html = render(
      <Input
        label="Listing name"
        isRequired
        validationMessages={{ valueMissing: "Enter a name." }}
      />,
    );
    expect(attribute(tag(html, /<input[^>]*>/), "aria-invalid")).toBe(
      undefined,
    );
    expect(html).not.toContain("Enter a name.");
    expect(html).not.toContain('slot="errorMessage"');
  });

  it("refuse a constraint without its translated message, and an empty label", () => {
    expect(() => render(<Input label="Name" isRequired />)).toThrow(
      "The Input has no validation message for valueMissing.",
    );
    expect(() =>
      render(
        <Input
          label="Email"
          type="email"
          validationMessages={{ valueMissing: "Enter it." }}
        />,
      ),
    ).toThrow("typeMismatch");
    expect(() =>
      render(
        <Textarea
          label="Summary"
          minLength={20}
          validationMessages={{ valueMissing: "Enter it." }}
        />,
      ),
    ).toThrow("The Textarea has no validation message for tooShort.");
    expect(() => render(<Input label=" " />)).toThrow(
      "The field label is empty",
    );
    expect(() =>
      render(<Input label="Name" characterCount={() => ""} />),
    ).toThrow("The character count is empty");
  });

  it("Textarea counts a controlled value and ties the count to the field", () => {
    const html = render(
      <Textarea
        label="Summary"
        value="Reads invoices."
        characterCount={(count) => `${count} of 160 characters`}
      />,
    );
    const textarea = /<textarea[^>]*>/;
    expect(labelOf(html, textarea)).toBe("Summary");
    expect(descriptions(html, textarea)).toEqual(["15 of 160 characters"]);
  });
});

describe("Select and Combobox", () => {
  it("Select labels its button with the label and the choice, and ties the help text and error to it", () => {
    const html = render(
      <Select
        label="License"
        placeholder="Choose a license"
        options={LICENSES}
        defaultValue="mit"
        description="Buyers accept it at checkout."
        errorMessage="Choose the license buyers get."
      />,
    );
    const button = /<button[^>]*aria-haspopup="listbox"[^>]*>/;
    expect(labelOf(html, button)).toBe("MIT License");
    expect(descriptions(html, button)).toEqual([
      "Buyers accept it at checkout.",
      "Choose the license buyers get.",
    ]);
  });

  it("a read-only Select is a read-only text field that still submits the choice", () => {
    const html = render(
      <Select
        label="License"
        placeholder="Choose a license"
        options={LICENSES}
        defaultValue="apache-2"
        name="license"
        isReadOnly
      />,
    );
    const input = /<input type="text"[^>]*>/;
    expect(tag(html, input)).toMatch(/readOnly=""/);
    expect(attribute(tag(html, input), "value")).toBe("Apache 2.0");
    expect(labelOf(html, input)).toBe("License");
    expect(html).toContain(
      '<input type="hidden" name="license" value="apache-2"/>',
    );
    expect(html).not.toContain("listbox");
  });

  it("Select needs a placeholder for the empty state", () => {
    expect(() =>
      render(<Select label="License" placeholder="" options={LICENSES} />),
    ).toThrow("The Select placeholder is empty");
  });

  it("Combobox is a labelled combobox whose list button stays out of the tab order", () => {
    const html = render(
      <Combobox
        label="Department"
        toggleLabel="Show departments"
        noResultsLabel="No departments match."
        options={LICENSES}
        description="Where buyers browse for it."
      />,
    );
    const input = /<input[^>]*role="combobox"[^>]*>|<input[^>]*>/;
    expect(tag(html, input)).toContain('role="combobox"');
    expect(labelOf(html, input)).toBe("Department");
    expect(descriptions(html, input)).toEqual(["Where buyers browse for it."]);
    const toggle = tag(html, /<button[^>]*aria-haspopup="listbox"[^>]*>/);
    expect(attribute(toggle, "tabindex")).toBe("-1");
    expect(attribute(toggle, "aria-label")).toBe("Show departments");
  });

  it("Combobox refuses an empty no-results text or list-button name", () => {
    expect(() =>
      render(
        <Combobox
          label="Department"
          toggleLabel="Show departments"
          noResultsLabel=" "
          options={LICENSES}
        />,
      ),
    ).toThrow("The Combobox noResultsLabel is empty");
    expect(() =>
      render(
        <Combobox
          label="Department"
          toggleLabel=""
          noResultsLabel="No departments match."
          options={LICENSES}
        />,
      ),
    ).toThrow("The Combobox toggleLabel is empty");
  });
});

describe("Checkbox, RadioGroup and Switch", () => {
  it("Checkbox is a native checkbox inside its label, with the help text and error tied to it", () => {
    const html = render(
      <Checkbox
        label="I accept the license terms"
        description="Required to buy."
        errorMessage="Accept the license terms to continue."
      />,
    );
    const input = /<input[^>]*type="checkbox"[^>]*>/;
    expect(html).toMatch(/<label[^>]*>[\s\S]*<input[^>]*type="checkbox"/);
    expect(descriptions(html, input)).toEqual([
      "Required to buy.",
      "Accept the license terms to continue.",
    ]);
    expect(attribute(tag(html, input), "aria-invalid")).toBe("true");
    // Checked shows a mark, not only a fill.
    expect(html).toContain("group-data-selected:block");
  });

  it("RadioGroup labels the group and ties each option's own help text to it", () => {
    const html = render(
      <RadioGroup
        label="Pricing"
        description="You can change it before the first sale."
        options={[
          { id: "free", label: "Free", description: "Anyone can download it." },
          { id: "paid", label: "One-time payment" },
        ]}
      />,
    );
    const group = /<div[^>]*role="radiogroup"[^>]*>/;
    expect(labelOf(html, group)).toBe("Pricing");
    expect(descriptions(html, group)).toEqual([
      "You can change it before the first sale.",
    ]);
    expect(descriptions(html, /<input[^>]*value="free"[^>]*>/)).toEqual([
      "Anyone can download it.",
      "You can change it before the first sale.",
    ]);
    expect(html.match(/type="radio"/g)).toHaveLength(2);
  });

  it("RadioGroup and Checkbox refuse required without a message", () => {
    expect(() =>
      render(
        <RadioGroup
          label="Pricing"
          isRequired
          options={[{ id: "free", label: "Free" }]}
        />,
      ),
    ).toThrow("The RadioGroup has no validation message for valueMissing.");
    expect(() => render(<Checkbox label="I accept" isRequired />)).toThrow(
      "The Checkbox has no validation message for valueMissing.",
    );
    expect(() =>
      render(<RadioGroup label="Pricing" options={[{ id: "a", label: "" }]} />),
    ).toThrow("A RadioGroup option label is empty");
  });

  it("Switch is a native checkbox with the switch role and its help text tied to it", () => {
    const html = render(
      <Switch
        label="Email me when a scan finds a problem"
        description="Sent to the address on your account."
      />,
    );
    const input = /<input[^>]*role="switch"[^>]*>/;
    expect(tag(html, input)).toContain('type="checkbox"');
    expect(descriptions(html, input)).toEqual([
      "Sent to the address on your account.",
    ]);
    expect(() => render(<Switch label="" />)).toThrow(
      "The Switch label is empty",
    );
  });
});

describe("Slider", () => {
  const PRICE = {
    label: "Price",
    lowLabel: "Lowest price",
    highLabel: "Highest price",
    currency: "USD",
    minValue: 0,
    maxValue: 100_000,
  };

  it("shows the range in the locale's currency format and names both thumbs", () => {
    const html = render(
      <Slider
        {...PRICE}
        defaultValue={[2_500, 25_000]}
        names={{ low: "price_min", high: "price_max" }}
        description="Filters the results."
        errorMessage="Lower the lowest price."
      />,
    );
    expect(html).toContain("$25.00 – $250.00");
    const low = /<input[^>]*aria-label="Lowest price"[^>]*>/;
    const high = /<input[^>]*aria-label="Highest price"[^>]*>/;
    expect(attribute(tag(html, low), "name")).toBe("price_min");
    expect(attribute(tag(html, low), "value")).toBe("2500");
    expect(attribute(tag(html, high), "value")).toBe("25000");
    expect(attribute(tag(html, high), "step")).toBe("100");
    expect(descriptions(html, low)).toEqual([
      "Filters the results.",
      "Lower the lowest price.",
    ]);
    expect(labelOf(html, high)).toBe("Highest price Price");
  });

  it("a read-only Slider shows the range without thumbs and still submits it", () => {
    const html = render(
      <Slider
        {...PRICE}
        value={[1_000, 9_900]}
        names={{ low: "price_min", high: "price_max" }}
        isReadOnly
      />,
    );
    expect(html).not.toContain('type="range"');
    expect(html).toContain("$10.00 – $99.00");
    expect(html).toContain('name="price_min" value="1000"');
    expect(html).toContain('name="price_max" value="9900"');
    expect(labelOf(html, /<div[^>]*role="group"[^>]*>/)).toBe("Price");
  });

  it("refuses prices that are not whole cents and a track that runs backwards", () => {
    expect(() => render(<Slider {...PRICE} minValue={0.5} />)).toThrow(
      "The Slider minValue must be a whole number of minor units",
    );
    expect(() => render(<Slider {...PRICE} step={0.5} />)).toThrow(
      "The Slider step must be a whole number",
    );
    expect(() => render(<Slider {...PRICE} value={[10.5, 100]} />)).toThrow(
      "A Slider value must be a whole number",
    );
    expect(() =>
      render(<Slider {...PRICE} minValue={100_000} maxValue={0} />),
    ).toThrow("minValue below maxValue");
    expect(() => render(<Slider {...PRICE} step={0} />)).toThrow(
      "a step of at least 1",
    );
    expect(() => render(<Slider {...PRICE} lowLabel="" />)).toThrow(
      "The Slider lowLabel is empty",
    );
  });
});

describe("FileUpload", () => {
  it("ties the size and type limits and the help text to the button that picks files", () => {
    const html = render(
      <FileUpload {...UPLOAD_PROPS} description="Buyers download these." />,
    );
    const choose = /<button[^>]*aria-describedby[^>]*>/;
    expect(descriptions(html, choose)).toEqual([
      "ZIP, up to 500 MB each",
      "Buyers download these.",
    ]);
    expect(labelOf(html, /<div role="group"[^>]*>/)).toBe("Files");
    // The file picker takes the same accept list as the checks.
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="\.zip"/);
    // Somewhere to announce a turned-away file, there before it is needed.
    expect(html).toMatch(/<div role="alert" id="[^"]+"><\/div>/);
  });

  it("lists files with the progress the caller reports, their size and a named remove button", () => {
    const html = render(
      <FileUpload
        {...UPLOAD_PROPS}
        files={[
          {
            id: "1",
            name: "invoice-parser.zip",
            size: 18_400_000,
            progress: 40,
          },
          {
            id: "2",
            name: "docs.zip",
            size: 950_000,
            errorMessage: "The upload stopped.",
          },
        ]}
        onRemove={() => undefined}
      />,
    );
    expect(html).toMatch(/<ul aria-label="Added files"/);
    expect(html).toContain('aria-valuenow="40"');
    expect(html).toContain("18.4 MB");
    expect(html).toContain("950 kB");
    expect(html).toContain('aria-label="Remove invoice-parser.zip"');
    expect(html).toContain("The upload stopped.");
  });

  it("read-only shows the files without a drop zone or remove buttons", () => {
    const html = render(
      <FileUpload
        {...UPLOAD_PROPS}
        files={[{ id: "1", name: "a.zip", size: 1_000 }]}
        onRemove={() => undefined}
        isReadOnly
      />,
    );
    expect(html).not.toContain("Choose files");
    expect(html).not.toContain("Remove a.zip");
    expect(html).toContain("a.zip");
  });

  it("refuses empty texts", () => {
    expect(() =>
      render(<FileUpload {...UPLOAD_PROPS} chooseLabel="" />),
    ).toThrow("The FileUpload chooseLabel is empty");
    expect(() => render(<FileUpload {...UPLOAD_PROPS} limits=" " />)).toThrow(
      "The FileUpload limits is empty",
    );
  });

  it("never uploads anything itself", () => {
    const contents = code("file-upload.tsx");
    expect(contents).not.toMatch(
      /\bfetch\(|XMLHttpRequest|sendBeacon|FormData/,
    );
  });
});

describe("Tabs, Accordion, Table, Stepper and CodeBlock (P0-12d)", () => {
  const tabItems = [
    { id: "all", label: "All", content: <p>Everything you own</p> },
    { id: "downloads", label: "Downloads", content: <p>Files</p> },
    { id: "api", label: "API keys", content: <p>Keys</p>, isDisabled: true },
  ];

  /** A Table with one sortable row-header column and one number column. */
  function ordersTable(
    selection: Partial<Parameters<typeof Table>[0]> = {},
  ): ReactElement {
    return (
      <Table label="Orders" {...(selection as object)}>
        <TableHeader>
          <TableColumn id="name" isRowHeader allowsSorting>
            Name
          </TableColumn>
          <TableColumn id="total" align="end">
            Total
          </TableColumn>
        </TableHeader>
        <TableBody>
          <TableRow id="order-1">
            <TableCell>Postgres MCP server</TableCell>
            <TableCell align="end">$12.00</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
  }

  it("Scroller is a named region in the tab order that declares the scroller layer", () => {
    const html = render(
      <Scroller label="Recent orders">
        <p>Wide content</p>
      </Scroller>,
    );
    expect(html).toMatch(/^<div role="region" aria-label="Recent orders"/);
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('data-layout="scroller"');
    expect(html).toMatch(/class="[^"]*\boverflow-x-auto\b/);
    // Its content's width never widens the column it sits in.
    expect(html).toMatch(/class="[^"]*\bcontain-inline-size\b/);
    expect(() => render(<Scroller label=" ">x</Scroller>)).toThrow(
      /Scroller label is empty/,
    );
  });

  it("Tabs names its tab list, selects the first tab and renders only its panel", () => {
    const html = render(<Tabs label="Library sections" items={tabItems} />);
    expect(html).toMatch(/aria-label="Library sections"[^>]*role="tablist"/);
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/aria-selected="true"[^>]*role="tab"[^>]*>All</);
    expect(html.match(/role="tabpanel"/g)).toHaveLength(1);
    expect(html).toContain("Everything you own");
    expect(html).not.toContain("Files");
    // The list scrolls sideways in a declared scroller instead of wrapping.
    expect(html).toMatch(
      /data-layout="scroller"[^>]*class="[^"]*overflow-x-auto/,
    );
    expect(TAB_CLASSES).toContain("whitespace-nowrap");
  });

  it("Tabs honors the default tab and refuses empty labels", () => {
    const html = render(
      <Tabs label="Sections" items={tabItems} defaultSelectedKey="downloads" />,
    );
    expect(html).toMatch(/aria-selected="true"[^>]*role="tab"[^>]*>Downloads</);
    expect(() => render(<Tabs label="" items={tabItems} />)).toThrow(
      /Tabs label is empty/,
    );
    expect(() =>
      render(
        <Tabs
          label="Sections"
          items={[{ id: "a", label: " ", content: null }]}
        />,
      ),
    ).toThrow(/A tab label is empty/);
  });

  it("put tab and step text only on backgrounds it is contrast-checked against", () => {
    const [tabText] = colors(TAB_CLASSES).text;
    expect(isCheckedPair(tabText ?? "", "--color-canvas")).toBe(true);
    expect(Object.keys(STEP_MARKER_CLASSES)).toEqual([...STEP_STATUSES]);
    for (const status of STEP_STATUSES) {
      const { text, background } = colors(STEP_MARKER_CLASSES[status]);
      expect(text, status).toHaveLength(1);
      expect(background, status).toHaveLength(1);
      expect(
        isCheckedPair(text[0] ?? "", background[0] ?? ""),
        `${status} marker`,
      ).toBe(true);
      const [label] = colors(STEP_LABEL_CLASSES[status]).text;
      expect(isCheckedPair(label ?? "", "--color-canvas"), status).toBe(true);
    }
  });

  it("Accordion puts each closed section's button in a heading, tied to its hidden panel", () => {
    const html = render(
      <Accordion
        headingLevel={2}
        items={[
          { id: "scan", title: "What does the scan check?", content: <p>A</p> },
          { id: "refund", title: "Can I get a refund?", content: <p>B</p> },
        ]}
      />,
    );
    expect(html.match(/<h2/g)).toHaveLength(2);
    const buttons = [
      ...html.matchAll(/<button[^>]*aria-controls="([^"]+)"[^>]*>/g),
    ];
    expect(buttons).toHaveLength(2);
    for (const [button, panelId] of buttons) {
      expect(button).toContain('aria-expanded="false"');
      expect(button).toContain('type="button"');
      expect(html).toMatch(
        new RegExp(`id="${panelId}"[^>]*role="group"[^>]*hidden=""`),
      );
    }
  });

  it("Accordion opens its default sections and refuses an empty title", () => {
    const html = render(
      <Accordion
        allowsMultipleExpanded
        defaultExpandedKeys={["a", "b"]}
        items={[
          { id: "a", title: "First", content: <p>A</p> },
          { id: "b", title: "Second", content: <p>B</p> },
        ]}
      />,
    );
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(2);
    expect(() =>
      render(<Accordion items={[{ id: "a", title: "", content: null }]} />),
    ).toThrow(/An Accordion title is empty/);
  });

  it("Table is a grid inside a scroller of the same name, with sortable headers marked", () => {
    const html = render(ordersTable());
    expect(html).toMatch(
      /^<div role="region" aria-label="Orders" tabindex="0" data-layout="scroller"/,
    );
    expect(html).toMatch(/<table[^>]*aria-label="Orders"[^>]*role="grid"/);
    expect(html).toMatch(/role="columnheader"[^>]*aria-sort="none"/);
    expect(html).toMatch(/role="rowheader"[^>]*>.*Postgres MCP server/);
    // Numbers line up at the end and never wrap.
    expect(html).toMatch(/class="[^"]*whitespace-nowrap text-end tabular-nums/);
    // No selection: no checkboxes.
    expect(html).not.toContain('type="checkbox"');
  });

  it("Table names its selection checkboxes with the caller's text, before each row's name", () => {
    const html = render(
      ordersTable({
        selectionMode: "multiple",
        selectionLabels: { selectAll: "Select all", select: "Select" },
      }),
    );
    expect(html).toContain('aria-multiselectable="true"');
    expect(html).toMatch(/<input aria-label="Select all"[^>]*type="checkbox"/);
    const row = html.match(
      /<input[^>]*aria-label="Select" aria-labelledby="([^ "]+) ([^"]+)"/,
    );
    expect(row).not.toBeNull();
    // The checkbox's own label, then the row header's cell.
    expect(html).toMatch(new RegExp(`id="${row?.[2]}"[^>]*role="rowheader"`));
  });

  it("Table refuses empty names and selection labels", () => {
    expect(() => render(ordersTable({ label: "" }))).toThrow(
      /Table label is empty/,
    );
    expect(() =>
      render(
        ordersTable({
          selectionMode: "multiple",
          selectionLabels: { selectAll: "", select: "Select" },
        }),
      ),
    ).toThrow(/Table selectAll label is empty/);
  });

  it("stepStatus: earlier steps are complete, then the current, then upcoming", () => {
    expect([0, 1, 2, 3].map((index) => stepStatus(index, 2))).toEqual([
      "complete",
      "complete",
      "current",
      "upcoming",
    ]);
    expect(stepStatus(0, 0)).toBe("current");
  });

  it("Stepper is a named ordered list that marks the current step and says which are complete", () => {
    const html = render(
      <Stepper
        label="Listing steps"
        steps={["Type", "Details", "Delivery"]}
        currentStep={1}
        completedLabel="Completed"
      />,
    );
    expect(html).toMatch(/^<ol aria-label="Listing steps"/);
    const items = [...html.matchAll(/<li[^>]*>/g)].map(([tag]) => tag);
    expect(items).toHaveLength(3);
    expect(items.map((tag) => tag.includes('aria-current="step"'))).toEqual([
      false,
      true,
      false,
    ]);
    expect(html.match(/<span class="sr-only">Completed<\/span>/g)).toHaveLength(
      1,
    );
    // The markers repeat the list's order, so screen readers skip them.
    expect(html.match(/<span aria-hidden="true"/g)).toHaveLength(3);
  });

  it("Stepper refuses a current step outside its steps and empty text", () => {
    const props = {
      label: "Steps",
      steps: ["One", "Two"],
      completedLabel: "Completed",
    };
    for (const currentStep of [-1, 2, 0.5, Number.NaN]) {
      expect(
        () => render(<Stepper {...props} currentStep={currentStep} />),
        String(currentStep),
      ).toThrow(/currentStep must be the index/);
    }
    expect(() =>
      render(<Stepper {...props} currentStep={0} completedLabel=" " />),
    ).toThrow(/completedLabel is empty/);
    expect(() =>
      render(<Stepper {...props} steps={["One", ""]} currentStep={0} />),
    ).toThrow(/A Stepper step is empty/);
  });

  it("CodeBlock shows the code as escaped plain text in a named scroller, never wrapped", () => {
    const code = '<script>alert("x")</script>\n  second line';
    const html = render(<CodeBlock label="Example" code={code} />);
    expect(html).toContain(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;\n  second line",
    );
    expect(html).not.toContain("<script>");
    expect(html).toMatch(
      /role="region" aria-label="Example" tabindex="0" data-layout="scroller"/,
    );
    expect(html).toMatch(/<pre class="[^"]*\bw-max\b[^"]*"><code id="[^"]+">/);
    expect(html).not.toMatch(/wrap-anywhere|whitespace-pre-wrap/);
    // No copy button unless asked for.
    expect(html).not.toContain("<button");
  });

  it("CodeBlock's copy button keeps one name and an empty live region until pressed", () => {
    const labels = { copy: "Copy", copied: "Copied", failed: "Couldn't copy" };
    const html = render(
      <CodeBlock label="Install command" code="npm i" copyLabels={labels} />,
    );
    expect(html).toMatch(/<span role="status"[^>]*><\/span>/);
    expect(html).toMatch(/<button[^>]*>.*Copy<\/span><\/button>/);
    expect(() =>
      render(<CopyButton text="x" labels={{ ...labels, failed: "" }} />),
    ).toThrow(/CopyButton failed label is empty/);
  });
});
