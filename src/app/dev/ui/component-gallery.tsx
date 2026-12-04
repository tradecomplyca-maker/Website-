import type { ReactNode } from "react";

import { Accordion } from "@/components/ui/accordion";
import { Avatar } from "@/components/ui/avatar";
import { Badge, BADGE_TONES } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { BUTTON_SIZES, BUTTON_VARIANTS } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { CodeBlock } from "@/components/ui/code-block";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { ChevronEndIcon, CloseIcon, PlusIcon } from "@/components/ui/icons";
import { Link } from "@/components/ui/link";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner, SPINNER_SIZES } from "@/components/ui/spinner";
import { Stepper } from "@/components/ui/stepper";
import { Tabs } from "@/components/ui/tabs";
import { THEMES, type Theme } from "@/lib/design-tokens";

import {
  STRESS_LISTINGS,
  STRESS_NAMES,
  STRESS_TOKENS,
  formatCount,
  formatMoney,
} from "../../../../tests/fixtures/stress-content";
import { Demo } from "./demo";
import { FormDemos } from "./form-demos";
import styles from "./gallery.module.css";
import {
  DialogDemos,
  DropdownMenuDemos,
  GalleryToastRegion,
  PopoverDemos,
  SheetDemos,
  ToastDemos,
  TooltipDemos,
} from "./overlay-demos";
import { PendingButtonDemo } from "./pending-button-demo";
import {
  EmptyTableDemo,
  SortableTableDemo,
  WideTableDemo,
} from "./table-demos";

// Every UI primitive from src/components/ui (P0-12a to P0-12d) in
// each variant and state, in the light and the dark theme side by side,
// with the stress content from tests/fixtures/stress-content.ts; the
// overlays (./overlay-demos.tsx) open on top of the page, in the page's
// theme. tests/dev-ui checks this page with axe, the keyboard and the
// layout check at all six widths. The
// sample text stands in for the translated strings each component takes as
// props; like the rest of the gallery it is not translated.

/** A stand-in for an uploaded profile picture: a head and shoulders on a tint. */
const SAMPLE_PICTURE = `data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='rgb(155 189 245)'/><circle cx='32' cy='26' r='12' fill='rgb(28 79 165)'/><path d='M10 64c2-13 11-20 22-20s20 7 22 20z' fill='rgb(28 79 165)'/></svg>",
)}`;

const NEW_TAB_HINT = "(opens in a new tab)";

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function slug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/** One component: a heading, then its demos once per theme. */
function ComponentSection({
  title,
  render,
}: {
  readonly title: string;
  readonly render: (theme: Theme) => ReactNode;
}) {
  const id = `component-${slug(title)}`;
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={styles.section}
    >
      <h2 id={`${id}-heading`} className={styles.heading}>
        {title}
      </h2>
      <div className={styles.themes}>
        {THEMES.map((theme) => (
          <div key={theme} data-theme={theme} className={styles.theme}>
            <h3 className={styles.subheading}>{capitalize(theme)} theme</h3>
            {render(theme)}
          </div>
        ))}
      </div>
    </section>
  );
}

function ButtonDemos() {
  return (
    <>
      <Demo label="Variants">
        <div className={styles.row}>
          {BUTTON_VARIANTS.map((variant) => (
            <Button key={variant} variant={variant}>
              {capitalize(variant)}
            </Button>
          ))}
        </div>
      </Demo>
      <Demo label="Sizes">
        <div className={styles.row}>
          {BUTTON_SIZES.map((size) => (
            <Button key={size} size={size} variant="secondary">
              Size {size}
            </Button>
          ))}
        </div>
      </Demo>
      <Demo label="Icon at the start or the end">
        <div className={styles.row}>
          <Button icon={<PlusIcon />}>Add a version</Button>
          <Button
            variant="secondary"
            icon={<ChevronEndIcon />}
            iconPosition="end"
          >
            Continue
          </Button>
        </div>
      </Demo>
      <Demo label="Disabled and loading">
        <div className={styles.row}>
          <Button isDisabled>Submit for review</Button>
          <Button variant="secondary" isDisabled>
            Save draft
          </Button>
          <Button loading loadingLabel="Submitting">
            Submit for review
          </Button>
        </div>
      </Demo>
      <Demo label="Loading after a press; presses while it loads are ignored">
        <PendingButtonDemo />
      </Demo>
      <Demo label="A 60-character label in a narrow column">
        <div className={styles.narrow}>
          <Button>{STRESS_NAMES.spaced}</Button>
          <Button variant="secondary">{STRESS_NAMES.unbroken}</Button>
        </div>
      </Demo>
    </>
  );
}

function IconButtonDemos() {
  return (
    <>
      <Demo label="Variants">
        <div className={styles.row}>
          {BUTTON_VARIANTS.map((variant) => (
            <IconButton
              key={variant}
              variant={variant}
              aria-label={`Close (${variant})`}
              icon={<CloseIcon />}
            />
          ))}
        </div>
      </Demo>
      <Demo label="Sizes and disabled">
        <div className={styles.row}>
          {BUTTON_SIZES.map((size) => (
            <IconButton
              key={size}
              size={size}
              variant="secondary"
              aria-label={`Add (size ${size})`}
              icon={<PlusIcon />}
            />
          ))}
          <IconButton isDisabled aria-label="Close" icon={<CloseIcon />} />
        </div>
      </Demo>
    </>
  );
}

function LinkDemos() {
  return (
    <>
      <Demo label="Inline, in running text">
        <p>
          Read the <Link href="/">refund policy</Link> before you buy. Sellers
          can also{" "}
          <Link
            href="https://example.com/docs"
            external
            newTabHint={NEW_TAB_HINT}
          >
            check their tax settings
          </Link>{" "}
          with the payment provider.
        </p>
      </Demo>
      <Demo label="Standalone">
        <div className={styles.row}>
          <Link href="/" variant="standalone">
            View all listings
          </Link>
          <Link
            href="https://example.com/docs"
            variant="standalone"
            external
            newTabHint={NEW_TAB_HINT}
          >
            Payment provider documentation
          </Link>
        </div>
      </Demo>
      <Demo label="A long URL wraps">
        <p>
          Source:{" "}
          <Link href={STRESS_TOKENS.url} external newTabHint={NEW_TAB_HINT}>
            {STRESS_TOKENS.url}
          </Link>
        </p>
      </Demo>
    </>
  );
}

function CardDemos({ theme }: { readonly theme: Theme }) {
  return (
    <>
      <Demo label="Plain">
        <Card>
          <p>A plain container for grouped content.</p>
        </Card>
      </Demo>
      <Demo label="Stress content in a narrow column">
        <ul className={styles.narrow}>
          {STRESS_LISTINGS.map((listing, index) => {
            const headingId = `card-${theme}-${index}`;
            return (
              <Card key={headingId} as="li" aria-labelledby={headingId}>
                <div className={styles.demo}>
                  <h4 id={headingId} className={styles.cardTitle}>
                    {listing.name}
                  </h4>
                  <p className={styles.label}>{listing.seller}</p>
                  <div className={styles.row}>
                    <span className={styles.price}>
                      {formatMoney(listing.price)}
                    </span>
                    <span className={styles.label}>
                      {formatCount(listing.reviewCount)} reviews
                    </span>
                    <Badge tone="success">Scanned</Badge>
                  </div>
                </div>
              </Card>
            );
          })}
        </ul>
      </Demo>
    </>
  );
}

function BadgeDemos() {
  return (
    <>
      <Demo label="Tones">
        <div className={styles.row}>
          {BADGE_TONES.map((tone) => (
            <Badge key={tone} tone={tone}>
              {capitalize(tone)}
            </Badge>
          ))}
        </div>
      </Demo>
      <Demo label="A 60-character word wraps">
        <div className={styles.narrow}>
          <Badge tone="info">{STRESS_NAMES.unbroken}</Badge>
        </div>
      </Demo>
    </>
  );
}

function AvatarDemos() {
  return (
    <>
      <Demo label="Initials, in each size">
        <div className={styles.row}>
          <Avatar name="Ada Lovelace" size="sm" />
          <Avatar name="Ada Lovelace" size="md" />
          <Avatar name="Ada Lovelace" size="lg" />
        </div>
      </Demo>
      <Demo label="Picture, in each size">
        <div className={styles.row}>
          <Avatar name="Grace Hopper" src={SAMPLE_PICTURE} size="sm" />
          <Avatar name="Grace Hopper" src={SAMPLE_PICTURE} size="md" />
          <Avatar name="Grace Hopper" src={SAMPLE_PICTURE} size="lg" />
        </div>
      </Demo>
      <Demo label="Beside the name (decorative), with 60-character names">
        <div className={styles.narrow}>
          {Object.values(STRESS_NAMES).map((name) => (
            <div key={name} className={styles.person}>
              <Avatar name={name} decorative />
              <span>{name}</span>
            </div>
          ))}
        </div>
      </Demo>
    </>
  );
}

function BreadcrumbDemos({ theme }: { readonly theme: Theme }) {
  return (
    <>
      <Demo label="Three levels">
        <Breadcrumbs
          label={`Breadcrumb, ${theme} theme`}
          items={[
            { label: "Home", href: "/" },
            { label: "AI agents", href: "/" },
            { label: "Customer support" },
          ]}
        />
      </Demo>
      <Demo label="60-character names wrap">
        <Breadcrumbs
          label={`Long breadcrumb, ${theme} theme`}
          items={[
            { label: "Home", href: "/" },
            { label: STRESS_NAMES.unbroken, href: "/" },
            { label: STRESS_NAMES.spaced },
          ]}
        />
      </Demo>
    </>
  );
}

function BannerDemos() {
  return (
    <>
      <Banner tone="info" title="Scheduled maintenance">
        Downloads may be slower on Sunday between 02:00 and 03:00 UTC.
      </Banner>
      <Banner tone="success" title="Listing submitted">
        It goes live once the security scan passes.
      </Banner>
      <Banner
        tone="warning"
        title="Payouts are paused"
        action={
          <Link href="/" variant="standalone">
            Update your bank details
          </Link>
        }
      >
        Your bank details need to be confirmed before the next payout.
      </Banner>
      <Banner tone="danger" title="An item you own failed a new scan">
        Stop using it until the seller ships a fixed version. Details:{" "}
        <Link href={STRESS_TOKENS.url} external newTabHint={NEW_TAB_HINT}>
          {STRESS_TOKENS.url}
        </Link>
      </Banner>
      <Banner tone="info">A banner without a title.</Banner>
    </>
  );
}

function EmptyStateDemos() {
  return (
    <>
      <EmptyState
        headingLevel={4}
        icon={<PlusIcon />}
        title="No listings yet"
        description="Listings you create appear here, with their scan status and sales."
        action={<Button icon={<PlusIcon />}>Create a listing</Button>}
      />
      <EmptyState
        headingLevel={4}
        title={`No results for ${STRESS_NAMES.unbroken}`}
        description="Check the spelling, or search all departments."
        action={
          <Link href="/" variant="standalone">
            Search all departments
          </Link>
        }
      />
    </>
  );
}

function LoadingDemos() {
  return (
    <>
      <Demo label="Skeleton: text, a picture and an avatar with a name">
        <div className={styles.narrow}>
          <Skeleton shape="text" lines={3} />
          <Skeleton shape="block" className={styles.pictureSkeleton} />
          <div className={styles.person}>
            <Skeleton shape="circle" size="md" />
            <Skeleton shape="text" lines={1} className={styles.grow} />
          </div>
        </div>
      </Demo>
      <Demo label="Spinner, in each size">
        <div className={styles.row}>
          {SPINNER_SIZES.map((size) => (
            <Spinner key={size} size={size} label={`Loading (${size})`} />
          ))}
        </div>
      </Demo>
      <Demo label="Progress bar">
        <div className={styles.narrow}>
          <ProgressBar label="Uploading files" value={0} />
          <ProgressBar label="Uploading files" value={40} />
          <ProgressBar
            label="Uploading files"
            value={3}
            maxValue={5}
            valueLabel="3 of 5 files"
          />
          <ProgressBar label="Scan complete" value={100} />
          <ProgressBar label="Scanning files" />
          <ProgressBar label={STRESS_NAMES.unbroken} value={72} />
        </div>
      </Demo>
    </>
  );
}

const LIBRARY_TABS = [
  ["all", "All", "Everything you own, newest first."],
  ["downloads", "Downloads", "Files you can download again at any time."],
  ["subscriptions", "Subscriptions", "Plans that renew, with their next date."],
  ["api-keys", "API keys", "Keys for the APIs you bought access to."],
  ["services", "Services", "Bookings and the messages that go with them."],
] as const;

function TabsDemos({ theme }: { readonly theme: Theme }) {
  return (
    <>
      <Demo label="The library's five sections">
        <div data-demo="tabs">
          <Tabs
            label={`Library sections, ${theme} theme`}
            items={LIBRARY_TABS.map(([id, label, text]) => ({
              id,
              label,
              content: <p>{text}</p>,
            }))}
          />
        </div>
      </Demo>
      <Demo label="Many tabs and a 60-character label scroll sideways; one is disabled">
        <div data-demo="long-tabs">
          <Tabs
            label={`Listing sections, ${theme} theme`}
            defaultSelectedKey="security"
            items={[
              ["overview", "Overview"],
              ["security", "Security report"],
              ["permissions", "Permissions"],
              ["versions", "Versions"],
              ["reviews", "Reviews"],
              ["questions", "Questions"],
              ["disabled", "Analytics"],
              ["long", STRESS_NAMES.spaced],
            ].map(([id = "", label = ""]) => ({
              id,
              label,
              isDisabled: id === "disabled",
              content: (
                <div className={styles.demo}>
                  <p>{label}</p>
                  <Link href="/" variant="standalone">
                    Open the full {label.toLowerCase()}
                  </Link>
                </div>
              ),
            }))}
          />
        </div>
      </Demo>
    </>
  );
}

function AccordionDemos() {
  return (
    <>
      <Demo label="One section open at a time">
        <div data-demo="accordion">
          <Accordion
            headingLevel={4}
            items={[
              {
                id: "scan",
                title: "What does the security scan check?",
                content: (
                  <p>
                    Known vulnerabilities in dependencies, secrets in the files,
                    and code that reaches outside its declared permissions.
                  </p>
                ),
              },
              {
                id: "refund",
                title: "Can I get a refund?",
                content: (
                  <p>
                    Within 14 days, when an item is broken or not as described.
                  </p>
                ),
              },
              {
                id: "license",
                title: "Where is my license key?",
                content: (
                  <p>
                    In your library, next to the item. Read the{" "}
                    <Link href="/">license terms</Link> for what it allows.
                  </p>
                ),
              },
            ]}
          />
        </div>
      </Demo>
      <Demo label="Several open at once, long text, one disabled">
        <div data-demo="long-accordion">
          <Accordion
            headingLevel={4}
            allowsMultipleExpanded
            defaultExpandedKeys={["long"]}
            items={[
              {
                id: "long",
                title: STRESS_NAMES.unbroken,
                content: <p>Source: {STRESS_TOKENS.url}</p>,
              },
              {
                id: "spaced",
                title: STRESS_NAMES.spaced,
                content: <p>{STRESS_TOKENS.sha256}</p>,
              },
              {
                id: "disabled",
                title: "Seller history (available after the first sale)",
                isDisabled: true,
                content: <p>No sales yet.</p>,
              },
            ]}
          />
        </div>
      </Demo>
    </>
  );
}

const WIZARD_STEPS = [
  "Type and department",
  "Details",
  "Delivery",
  "Manifest",
  "Pricing and license",
  "Review and submit",
];

function StepperDemos({ theme }: { readonly theme: Theme }) {
  return (
    <>
      <Demo label="The listing wizard at step 3 of 6">
        <div data-demo="stepper">
          <Stepper
            label={`Listing steps, ${theme} theme`}
            steps={WIZARD_STEPS}
            currentStep={2}
            completedLabel="Completed"
          />
        </div>
      </Demo>
      <Demo label="The first and the last step">
        <div className={styles.stack}>
          <Stepper
            label={`Listing steps at the start, ${theme} theme`}
            steps={WIZARD_STEPS}
            currentStep={0}
            completedLabel="Completed"
          />
          <Stepper
            label={`Listing steps at the end, ${theme} theme`}
            steps={WIZARD_STEPS}
            currentStep={WIZARD_STEPS.length - 1}
            completedLabel="Completed"
          />
        </div>
      </Demo>
      <Demo label="60-character step names wrap">
        <Stepper
          label={`Long steps, ${theme} theme`}
          steps={[
            STRESS_NAMES.spaced,
            STRESS_NAMES.unbroken,
            STRESS_NAMES.wide,
          ]}
          currentStep={1}
          completedLabel="Completed"
        />
      </Demo>
    </>
  );
}

const COPY_LABELS = {
  copy: "Copy",
  copied: "Copied",
  failed: "Couldn't copy. The code is selected; copy it with your keyboard.",
};

/** A license check with every option spelled out: one line of 300 characters. */
const LONG_CODE_LINE = `curl --fail --silent --show-error --retry 3 --header "Authorization: Bearer $AI_MARKET_TOKEN" --header "Accept: application/json" "https://api.example.com/v1/licenses/check?listing=autonomous-customer-support-orchestrator&version=3.12.0&machine=build-runner-07&key=$LICENSE_KEY" --output license.json`;

const JSON_RESPONSE = `{
  "license": "valid",
  "listing": "${STRESS_NAMES.unbroken}",
  "expires_at": "2027-12-04T00:00:00Z",
  "checksum": "${STRESS_TOKENS.sha256}"
}`;

function CodeBlockDemos({ theme }: { readonly theme: Theme }) {
  return (
    <>
      <Demo label="A command with a copy button">
        <div data-demo="code-block">
          <CodeBlock
            label={`Install command, ${theme} theme`}
            code="npx @ai-market/cli install postgres-mcp"
            copyLabels={COPY_LABELS}
          />
        </div>
      </Demo>
      <Demo label="A 300-character line scrolls sideways inside its box">
        <div data-demo="long-code-block">
          <CodeBlock
            label={`License check command, ${theme} theme`}
            code={LONG_CODE_LINE}
            copyLabels={COPY_LABELS}
          />
        </div>
      </Demo>
      <Demo label="Several lines, without a copy button">
        <CodeBlock
          label={`License check response, ${theme} theme`}
          code={JSON_RESPONSE}
        />
      </Demo>
    </>
  );
}

/** The Combobox demo's long list, read from docs/CATEGORIES.md by the page. */
export interface GalleryDepartment {
  readonly id: string;
  readonly label: string;
}

const FORM_SECTIONS = [
  ["Input", "input"],
  ["Textarea", "textarea"],
  ["Select", "select"],
  ["Combobox", "combobox"],
  ["Checkbox", "checkbox"],
  ["RadioGroup", "radio"],
  ["Switch", "switch"],
  ["Slider", "slider"],
  ["FileUpload", "file-upload"],
  ["FormField and form errors", "form"],
] as const;

export function ComponentGallery({
  departments,
}: {
  readonly departments: readonly GalleryDepartment[];
}) {
  return (
    <div id="components" className={styles.components}>
      <div className={styles.intro}>
        <h2 className={styles.title}>Components</h2>
        <p className={styles.muted}>
          The primitives in{" "}
          <code className={styles.code}>src/components/ui</code>, in every
          variant and state. Dialogs, sheets, popovers, tooltips, menus and
          toasts open on top of the page, in the page&apos;s theme.
        </p>
      </div>
      <ComponentSection title="Button" render={() => <ButtonDemos />} />
      <ComponentSection title="IconButton" render={() => <IconButtonDemos />} />
      <ComponentSection title="Link" render={() => <LinkDemos />} />
      <ComponentSection
        title="Card"
        render={(theme) => <CardDemos theme={theme} />}
      />
      <ComponentSection title="Badge" render={() => <BadgeDemos />} />
      <ComponentSection title="Avatar" render={() => <AvatarDemos />} />
      <ComponentSection
        title="Breadcrumbs"
        render={(theme) => <BreadcrumbDemos theme={theme} />}
      />
      <ComponentSection title="Banner" render={() => <BannerDemos />} />
      <ComponentSection title="EmptyState" render={() => <EmptyStateDemos />} />
      <ComponentSection
        title="Skeleton, Spinner and ProgressBar"
        render={() => <LoadingDemos />}
      />
      <ComponentSection
        title="Tabs"
        render={(theme) => <TabsDemos theme={theme} />}
      />
      <ComponentSection title="Accordion" render={() => <AccordionDemos />} />
      <ComponentSection
        title="Table"
        render={(theme) => (
          <>
            <SortableTableDemo theme={theme} />
            <WideTableDemo theme={theme} />
            <EmptyTableDemo theme={theme} />
          </>
        )}
      />
      <ComponentSection
        title="Stepper"
        render={(theme) => <StepperDemos theme={theme} />}
      />
      <ComponentSection
        title="CodeBlock"
        render={(theme) => <CodeBlockDemos theme={theme} />}
      />
      {FORM_SECTIONS.map(([title, component]) => (
        <ComponentSection
          key={component}
          title={title}
          render={() => (
            <FormDemos component={component} departments={departments} />
          )}
        />
      ))}
      <ComponentSection title="Dialog" render={() => <DialogDemos />} />
      <ComponentSection title="Sheet" render={() => <SheetDemos />} />
      <ComponentSection title="Popover" render={() => <PopoverDemos />} />
      <ComponentSection title="Tooltip" render={() => <TooltipDemos />} />
      <ComponentSection
        title="DropdownMenu"
        render={() => <DropdownMenuDemos />}
      />
      <ComponentSection title="Toast" render={() => <ToastDemos />} />
      <GalleryToastRegion />
    </div>
  );
}
