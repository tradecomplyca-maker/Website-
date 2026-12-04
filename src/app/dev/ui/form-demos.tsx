"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Form } from "react-aria-components/Form";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { FileUpload, type UploadFile } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { RadioGroup, type RadioOption } from "@/components/ui/radio-group";
import { Select, type SelectOption } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatFileSize, type FileRejectionReason } from "@/lib/file-checks";

import {
  STRESS_NAMES,
  STRESS_TOKENS,
} from "../../../../tests/fixtures/stress-content";
import { Demo } from "./demo";
import styles from "./gallery.module.css";

// The form controls from src/components/ui (P0-12b, D-028) in each state:
// empty, filled, disabled, read-only and with an error, plus stress
// content, and a form that shows what happens on submit. A client file
// because the controls take functions as props (a character count, a
// rejection message), which can't cross from a Server Component. The
// sample text stands in for translated strings and is not translated.

const NAME_MESSAGES = {
  valueMissing: "Enter a name for the listing.",
  tooShort: "Use at least 3 characters.",
};

const EMAIL_MESSAGES = {
  valueMissing: "Enter an email address.",
  typeMismatch: "Enter an email address like name@example.com.",
};

const characters = (maximum: number) => (count: number) =>
  `${count} of ${maximum} characters`;

const LICENSES: readonly SelectOption[] = [
  { id: "mit", label: "MIT" },
  { id: "apache-2.0", label: "Apache 2.0" },
  { id: "commercial-single", label: "Commercial, one seat" },
  { id: "commercial-team", label: "Commercial, up to 25 seats" },
  {
    id: "enterprise",
    label: "Enterprise (contact the seller)",
    isDisabled: true,
  },
];

const PRICING: readonly RadioOption[] = [
  { id: "free", label: "Free", description: "Anyone can download it." },
  {
    id: "one-time",
    label: "One-time payment",
    description: "Buyers pay once and get updates for a year.",
  },
  {
    id: "monthly",
    label: "Monthly subscription",
    description: "Buyers pay each month and can cancel at any time.",
  },
];

function InputStates() {
  return (
    <>
      <Demo label="Empty, with help text">
        <Input
          label="Listing name"
          description="Shown on the listing card and in search results."
          placeholder="Support Triage Agent"
        />
      </Demo>
      <Demo label="Filled, with a character count">
        <Input
          label="Listing name"
          defaultValue="Invoice Parser"
          maxLength={60}
          characterCount={characters(60)}
        />
      </Demo>
      <Demo label="Checked when it loses focus (type, then press Tab)">
        <div data-demo="blur-validation">
          <Input
            label="Contact email"
            type="email"
            isRequired
            validationMessages={EMAIL_MESSAGES}
          />
        </div>
      </Demo>
      <Demo label="Disabled">
        <Input label="Seller ID" defaultValue="slr_7f3k2m" isDisabled />
      </Demo>
      <Demo label="Read-only">
        <Input
          label="Listing ID"
          defaultValue="lst_9c1d4e8a"
          isReadOnly
          description="Assigned when the draft was created."
        />
      </Demo>
      <Demo label="Error">
        <Input
          label="Listing name"
          defaultValue="Invoice Parser"
          description="Shown on the listing card and in search results."
          errorMessage="A listing with this name already exists. Choose another name."
        />
      </Demo>
      <Demo label="Stress: a 60-character label, value, URL hint and error">
        <Input
          label={STRESS_NAMES.spaced}
          defaultValue={STRESS_NAMES.unbroken}
          description={STRESS_TOKENS.url}
          errorMessage={`${STRESS_NAMES.unbroken} is too long for a listing name.`}
          maxLength={60}
          characterCount={characters(60)}
        />
      </Demo>
    </>
  );
}

function TextareaStates() {
  return (
    <>
      <Demo label="Empty, with help text and a character count">
        <Textarea
          label="Summary"
          description="One or two sentences buyers see in search results."
          maxLength={160}
          characterCount={characters(160)}
        />
      </Demo>
      <Demo label="Filled">
        <Textarea
          label="Summary"
          defaultValue="Reads PDF and scanned invoices, extracts line items and totals, and posts them to your accounting system."
          maxLength={160}
          characterCount={characters(160)}
        />
      </Demo>
      <Demo label="Disabled">
        <Textarea
          label="Review reply"
          defaultValue="Thanks for the report. Version 2.1 fixes the import."
          isDisabled
        />
      </Demo>
      <Demo label="Read-only">
        <Textarea
          label="Reason for rejection"
          defaultValue="The listing asks for network access it doesn't explain. Add a reason for each domain."
          isReadOnly
        />
      </Demo>
      <Demo label="Error">
        <Textarea
          label="Summary"
          defaultValue="Best tool ever!!!"
          errorMessage="Describe what the listing does; the summary can't be only praise."
        />
      </Demo>
      <Demo label="Stress: a long URL and an unbroken word">
        <Textarea
          label={STRESS_NAMES.wide}
          defaultValue={`${STRESS_TOKENS.url} ${STRESS_TOKENS.sha256}`}
          description={STRESS_TOKENS.sha256}
        />
      </Demo>
    </>
  );
}

function SelectStates() {
  return (
    <>
      <Demo label="Empty">
        <Select
          label="License"
          placeholder="Choose a license"
          options={LICENSES}
          description="Buyers accept it at checkout."
        />
      </Demo>
      <Demo label="Filled">
        <div data-demo="select-filled">
          <Select
            label="License"
            placeholder="Choose a license"
            options={LICENSES}
            defaultValue="apache-2.0"
          />
        </div>
      </Demo>
      <Demo label="Disabled">
        <Select
          label="License"
          placeholder="Choose a license"
          options={LICENSES}
          defaultValue="mit"
          isDisabled
        />
      </Demo>
      <Demo label="Read-only">
        <Select
          label="License"
          placeholder="Choose a license"
          options={LICENSES}
          defaultValue="commercial-team"
          isReadOnly
          description="Licenses can't change after the first sale."
        />
      </Demo>
      <Demo label="Error">
        <Select
          label="License"
          placeholder="Choose a license"
          options={LICENSES}
          errorMessage="Choose the license buyers get."
        />
      </Demo>
      <Demo label="Stress: 60-character options">
        <Select
          label={STRESS_NAMES.spaced}
          placeholder={STRESS_NAMES.unbroken}
          options={Object.values(STRESS_NAMES).map((name) => ({
            id: name,
            label: name,
          }))}
          defaultValue={STRESS_NAMES.unbroken}
        />
      </Demo>
    </>
  );
}

function ComboboxStates({
  departments,
}: {
  readonly departments: readonly ComboboxOption[];
}) {
  const shared = {
    label: "Department",
    options: departments,
    placeholder: "Type to search",
    toggleLabel: "Show all departments",
    noResultsLabel: "No departments match.",
  };
  return (
    <>
      <Demo label={`Empty: searches all ${departments.length} departments`}>
        <div data-demo="combobox-empty">
          <Combobox {...shared} description="Where buyers browse for it." />
        </div>
      </Demo>
      <Demo label="Filled">
        <Combobox {...shared} defaultValue={departments[0]?.id} />
      </Demo>
      <Demo label="Disabled">
        <Combobox {...shared} defaultValue={departments[1]?.id} isDisabled />
      </Demo>
      <Demo label="Read-only">
        <Combobox {...shared} defaultValue={departments[2]?.id} isReadOnly />
      </Demo>
      <Demo label="Error">
        <Combobox
          {...shared}
          errorMessage="Choose the department buyers browse."
        />
      </Demo>
    </>
  );
}

function CheckboxStates() {
  return (
    <>
      <Demo label="Empty, with help text">
        <div data-demo="checkbox-empty">
          <Checkbox
            label="I own this content or have the right to sell it"
            description="Required before a listing can be submitted."
          />
        </div>
      </Demo>
      <Demo label="Checked">
        <Checkbox label="Send me a copy of each receipt" defaultSelected />
      </Demo>
      <Demo label="Disabled, unchecked and checked">
        <div className={styles.stack}>
          <Checkbox label="Offer a free trial" isDisabled />
          <Checkbox label="Scanned before listing" isDisabled defaultSelected />
        </div>
      </Demo>
      <Demo label="Read-only, unchecked and checked">
        <div className={styles.stack}>
          <Checkbox label="Seller verified" isReadOnly />
          <Checkbox label="License accepted" isReadOnly defaultSelected />
        </div>
      </Demo>
      <Demo label="Error">
        <Checkbox
          label="I accept the license terms"
          errorMessage="Accept the license terms to continue."
        />
      </Demo>
      <Demo label="Stress: a 60-character label">
        <div className={styles.narrow}>
          <Checkbox
            label={STRESS_NAMES.unbroken}
            description={STRESS_NAMES.spaced}
          />
        </div>
      </Demo>
    </>
  );
}

function RadioStates() {
  return (
    <>
      <Demo label="Empty, with help text per option">
        <div data-demo="radio-empty">
          <RadioGroup
            label="Pricing"
            options={PRICING}
            description="You can change it before the first sale."
          />
        </div>
      </Demo>
      <Demo label="Chosen">
        <RadioGroup label="Pricing" options={PRICING} defaultValue="one-time" />
      </Demo>
      <Demo label="Disabled">
        <RadioGroup
          label="Pricing"
          options={PRICING}
          defaultValue="free"
          isDisabled
        />
      </Demo>
      <Demo label="Read-only">
        <RadioGroup
          label="Pricing"
          options={PRICING}
          defaultValue="monthly"
          isReadOnly
        />
      </Demo>
      <Demo label="Error, with one option disabled">
        <RadioGroup
          label="Pricing"
          options={PRICING.map((option) =>
            option.id === "monthly" ? { ...option, isDisabled: true } : option,
          )}
          errorMessage="Choose how buyers pay."
        />
      </Demo>
      <Demo label="Stress: 60-character options in a narrow column">
        <div className={styles.narrow}>
          <RadioGroup
            label={STRESS_NAMES.spaced}
            options={Object.values(STRESS_NAMES).map((name) => ({
              id: name,
              label: name,
            }))}
          />
        </div>
      </Demo>
    </>
  );
}

function SwitchStates() {
  return (
    <>
      <Demo label="Off, with help text">
        <div data-demo="switch-off">
          <Switch
            label="Email me when a scan finds a problem"
            description="Sent to the address on your account."
          />
        </div>
      </Demo>
      <Demo label="On">
        <Switch label="Show my listings in search" defaultSelected />
      </Demo>
      <Demo label="Disabled, off and on">
        <div className={styles.stack}>
          <Switch label="Accept payments in more currencies" isDisabled />
          <Switch
            label="Two-factor authentication"
            isDisabled
            defaultSelected
          />
        </div>
      </Demo>
      <Demo label="Read-only, on">
        <Switch label="Automatic daily re-scans" isReadOnly defaultSelected />
      </Demo>
      <Demo label="Error">
        <Switch
          label="Instant payouts"
          errorMessage="Add a bank account before you turn on instant payouts."
        />
      </Demo>
      <Demo label="Stress: a 60-character label">
        <div className={styles.narrow}>
          <Switch label={STRESS_NAMES.unbroken} defaultSelected />
        </div>
      </Demo>
    </>
  );
}

const PRICE_LIMITS = {
  label: "Price",
  lowLabel: "Lowest price",
  highLabel: "Highest price",
  currency: "USD",
  minValue: 0,
  maxValue: 100_000,
} as const;

function SliderStates() {
  return (
    <>
      <Demo label="Empty: the whole range">
        <div data-demo="slider-empty">
          <Slider
            {...PRICE_LIMITS}
            description="Filters the results as you move the handles."
          />
        </div>
      </Demo>
      <Demo label="Filled">
        <Slider {...PRICE_LIMITS} defaultValue={[2_500, 25_000]} />
      </Demo>
      <Demo label="Disabled">
        <Slider {...PRICE_LIMITS} defaultValue={[0, 50_000]} isDisabled />
      </Demo>
      <Demo label="Read-only">
        <Slider {...PRICE_LIMITS} defaultValue={[1_000, 9_900]} isReadOnly />
      </Demo>
      <Demo label="Error">
        <Slider
          {...PRICE_LIMITS}
          defaultValue={[99_000, 100_000]}
          errorMessage="No listings cost this much. Lower the lowest price."
        />
      </Demo>
      <Demo label="Stress: $0.00 to $99,999.99 in a narrow column">
        <div className={styles.narrow}>
          <Slider {...PRICE_LIMITS} maxValue={9_999_999} />
        </div>
      </Demo>
    </>
  );
}

const ARCHIVE_TYPES = [".zip", ".tar.gz", "application/zip"];
const MAX_ARCHIVE_SIZE = 500_000_000;

const REJECTION_TEXT: Record<FileRejectionReason, (name: string) => string> = {
  type: (name) => `${name} isn't a ZIP or TAR.GZ file.`,
  size: (name) =>
    `${name} is larger than ${formatFileSize(MAX_ARCHIVE_SIZE, "en-US")}.`,
  count: (name) => `${name} wasn't added: a listing has at most 3 files.`,
};

const UPLOAD_TEXT = {
  label: "Files",
  instructions: "Drag files here, or",
  chooseLabel: "Choose files",
  dropLabel: "Drop or paste files",
  limits: `ZIP or TAR.GZ, up to ${formatFileSize(MAX_ARCHIVE_SIZE, "en-US")} each, at most 3 files`,
  fileListLabel: "Added files",
  removeLabel: (name: string) => `Remove ${name}`,
  rejectionMessage: ({
    fileName,
    reason,
  }: {
    fileName: string;
    reason: FileRejectionReason;
  }) => REJECTION_TEXT[reason](fileName),
  accept: ARCHIVE_TYPES,
  maxFileSize: MAX_ARCHIVE_SIZE,
  maxFiles: 3,
};

const UPLOADING: readonly UploadFile[] = [
  {
    id: "1",
    name: "invoice-parser-2.1.0.zip",
    size: 18_400_000,
    progress: 100,
    progressLabel: "Uploaded",
  },
  {
    id: "2",
    name: `${STRESS_NAMES.unbroken}.tar.gz`,
    size: 412_000_000,
    progress: 40,
    progressLabel: "40%",
  },
  {
    id: "3",
    name: "docs.zip",
    size: 950_000,
    progress: 0,
    progressLabel: "Waiting",
    errorMessage: "The upload stopped. Check your connection and try again.",
  },
];

/**
 * Adds the files a person picks or drops to the list, as an upload task
 * will, but uploads nothing: the list shows them without progress.
 */
function InteractiveFileUpload() {
  const [files, setFiles] = useState<readonly UploadFile[]>([]);
  return (
    <FileUpload
      {...UPLOAD_TEXT}
      files={files}
      onAdd={(added) =>
        setFiles((current) => [
          ...current,
          ...added.map((file) => ({
            id: `${file.name}-${file.size}-${file.lastModified}`,
            name: file.name,
            size: file.size,
          })),
        ])
      }
      onRemove={(id) =>
        setFiles((current) => current.filter((file) => file.id !== id))
      }
    />
  );
}

function FileUploadStates() {
  return (
    <>
      <Demo label="Empty: pick, drop or paste files (nothing is uploaded)">
        <div data-demo="file-upload">
          <InteractiveFileUpload />
        </div>
      </Demo>
      <Demo label="Filled, with progress the caller reports">
        <FileUpload {...UPLOAD_TEXT} files={UPLOADING} onRemove={() => {}} />
      </Demo>
      <Demo label="Disabled">
        <FileUpload
          {...UPLOAD_TEXT}
          files={UPLOADING.slice(0, 1)}
          onRemove={() => {}}
          isDisabled
        />
      </Demo>
      <Demo label="Read-only">
        <FileUpload
          {...UPLOAD_TEXT}
          files={UPLOADING.slice(0, 1)}
          isReadOnly
          description="Files can't change while the listing is in review."
        />
      </Demo>
      <Demo label="Error">
        <FileUpload
          {...UPLOAD_TEXT}
          files={[]}
          errorMessage="Add at least one file buyers can download."
        />
      </Demo>
    </>
  );
}

/** Names the demo's pretend server turns away, to show a server error. */
const TAKEN_NAMES = new Set(["invoice parser"]);

/**
 * A listing form. Submitting it empty moves focus to the first field with
 * an error; each error appears below its field. A name in TAKEN_NAMES gets
 * an error back from a pretend server after a short wait: what was typed
 * stays, the error shows on the name, and focus moves there.
 */
function SubmitDemo({
  departments,
}: {
  readonly departments: readonly ComboboxOption[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (Object.keys(serverErrors).length === 0) return;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [serverErrors]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    setSaving(true);
    setStatus("");
    window.setTimeout(() => {
      setSaving(false);
      if (TAKEN_NAMES.has(name.trim().toLowerCase())) {
        setServerErrors({
          name: "A listing with this name already exists. Choose another name.",
        });
      } else {
        setServerErrors({});
        setStatus("Submitted for review.");
      }
    }, 300);
  };

  return (
    <Form
      ref={form}
      validationErrors={serverErrors}
      onSubmit={submit}
      className={styles.form}
      data-demo="submit-form"
    >
      <Input
        name="name"
        label="Listing name"
        description='"Invoice Parser" is taken, to show an error from the server.'
        isRequired
        minLength={3}
        maxLength={60}
        characterCount={characters(60)}
        validationMessages={NAME_MESSAGES}
      />
      <Textarea
        name="summary"
        label="Summary"
        isRequired
        maxLength={160}
        characterCount={characters(160)}
        validationMessages={{ valueMissing: "Write a short summary." }}
      />
      <Combobox
        name="department"
        label="Department"
        options={departments}
        toggleLabel="Show all departments"
        noResultsLabel="No departments match."
        isRequired
        validationMessages={{ valueMissing: "Choose a department." }}
      />
      <Select
        name="license"
        label="License"
        placeholder="Choose a license"
        options={LICENSES}
        isRequired
        validationMessages={{ valueMissing: "Choose a license." }}
      />
      <RadioGroup
        name="pricing"
        label="Pricing"
        options={PRICING}
        isRequired
        validationMessages={{ valueMissing: "Choose how buyers pay." }}
      />
      <Checkbox
        name="attestation"
        label="I own this content or have the right to sell it"
        isRequired
        validationMessages={{ valueMissing: "Confirm you can sell this." }}
      />
      <div className={styles.row}>
        <Button type="submit" loading={saving} loadingLabel="Submitting">
          Submit for review
        </Button>
        <output role="status">{status}</output>
      </div>
    </Form>
  );
}

export function FormDemos({
  component,
  departments,
}: {
  readonly component:
    | "input"
    | "textarea"
    | "select"
    | "combobox"
    | "checkbox"
    | "radio"
    | "switch"
    | "slider"
    | "file-upload"
    | "form";
  readonly departments: readonly ComboboxOption[];
}) {
  switch (component) {
    case "input":
      return <InputStates />;
    case "textarea":
      return <TextareaStates />;
    case "select":
      return <SelectStates />;
    case "combobox":
      return <ComboboxStates departments={departments} />;
    case "checkbox":
      return <CheckboxStates />;
    case "radio":
      return <RadioStates />;
    case "switch":
      return <SwitchStates />;
    case "slider":
      return <SliderStates />;
    case "file-upload":
      return <FileUploadStates />;
    case "form":
      return (
        <Demo label="Submit it empty, then fix one field at a time">
          <SubmitDemo departments={departments} />
        </Demo>
      );
  }
}
