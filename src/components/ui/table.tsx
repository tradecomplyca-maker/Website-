"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  Cell,
  Checkbox as AriaCheckbox,
  Column,
  Row,
  Table as AriaTable,
  TableBody as AriaTableBody,
  TableHeader as AriaTableHeader,
  useTableOptions,
  type Selection,
  type SortDescriptor,
  type SortDirection,
} from "react-aria-components/Table";

import { cx } from "@/lib/class-names";
import { requireText } from "@/lib/required-text";

import { CHECKBOX_BOX_CLASSES } from "./checkbox";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  CheckIcon,
  MinusIcon,
} from "./icons";
import { Scroller } from "./scroller";

export type { Selection, SortDescriptor, SortDirection };

// Rows of data to compare, such as a seller's listings or the admin review
// queue (docs/UI.md; D-030). React Aria's Table: a grid that is one stop in
// the tab order, where the arrow keys move between rows and cells, Enter
// on a sortable column's header sorts by it (`aria-sort` tells screen
// readers how), and Space selects a row when rows can be selected. Sorting
// changes no rows here: `onSortChange` tells the caller, which sorts (on
// the server, for a paginated list) and passes the rows back in order.
//
// A table wider than its column scrolls sideways inside a named, focusable
// Scroller, so the page never does; the table has the same name. Columns
// are as wide as their content, up to 320 px, past which text wraps
// between words; numbers and prices (`align="end"`) never wrap and line up
// at the end. Compose it as
// <Table><TableHeader><TableColumn/>…</TableHeader><TableBody><TableRow><TableCell/>…</TableRow></TableBody></Table>.

/** The selection checkboxes' names; React Aria's own are English. */
export interface TableSelectionLabels {
  /** Names the checkbox in the header, such as "Select all". */
  readonly selectAll: string;
  /** Read before each row's name on its checkbox, such as "Select". */
  readonly select: string;
}

const SelectionLabelsContext = createContext<TableSelectionLabels | null>(null);

type SelectionProps =
  | {
      readonly selectionMode?: "none";
      readonly selectionLabels?: never;
      readonly selectedKeys?: never;
      readonly defaultSelectedKeys?: never;
      readonly onSelectionChange?: never;
    }
  | {
      /** Each row gets a checkbox, and the header one that selects every row. */
      readonly selectionMode: "multiple";
      readonly selectionLabels: TableSelectionLabels;
      readonly selectedKeys?: Selection;
      readonly defaultSelectedKeys?: Selection;
      readonly onSelectionChange?: (keys: Selection) => void;
    };

export type TableProps = SelectionProps & {
  /** Names the table and the box it scrolls in, such as "Your listings". */
  readonly label: string;
  /** A TableHeader and a TableBody. */
  readonly children: ReactNode;
  /** The column the rows are sorted by, and the direction. */
  readonly sortDescriptor?: SortDescriptor;
  /** Called when the reader asks to sort by a column; sort the rows and pass the new descriptor. */
  readonly onSortChange?: (descriptor: SortDescriptor) => void;
  /** Layout only, such as a margin. */
  readonly className?: string;
};

export function Table({
  label,
  children,
  sortDescriptor,
  onSortChange,
  className,
  ...selection
}: TableProps) {
  const name = requireText(label, "The Table label");
  const labels =
    selection.selectionMode === "multiple"
      ? {
          selectAll: requireText(
            selection.selectionLabels.selectAll,
            "The Table selectAll label",
          ),
          select: requireText(
            selection.selectionLabels.select,
            "The Table select label",
          ),
        }
      : null;
  return (
    <Scroller
      label={name}
      className={cx("rounded border border-border bg-canvas", className)}
    >
      <SelectionLabelsContext value={labels}>
        <AriaTable
          aria-label={name}
          selectionMode={selection.selectionMode ?? "none"}
          selectionBehavior="toggle"
          selectedKeys={selection.selectedKeys}
          defaultSelectedKeys={selection.defaultSelectedKeys}
          onSelectionChange={selection.onSelectionChange}
          sortDescriptor={sortDescriptor}
          onSortChange={onSortChange}
          className="w-max min-w-full border-collapse text-sm text-fg"
        >
          {children}
        </AriaTable>
      </SelectionLabelsContext>
    </Scroller>
  );
}

/** The focus ring inside a row, a header or a cell, where the Scroller can't cut it off. */
const FOCUS_INSIDE_CLASSES =
  "data-focus-visible:outline-2 data-focus-visible:outline-solid data-focus-visible:-outline-offset-2 data-focus-visible:outline-focus";

const ALIGN_CLASSES = {
  start: "text-start",
  end: "whitespace-nowrap text-end tabular-nums",
} as const;

export type TableAlign = keyof typeof ALIGN_CLASSES;

/** A row's checkbox, or the header's, drawn like a Checkbox's box. */
function SelectionCheckbox({ label }: { readonly label: string }) {
  return (
    <AriaCheckbox
      slot="selection"
      aria-label={label}
      className="group flex size-6 items-center justify-center rounded"
    >
      <span
        className={cx(
          CHECKBOX_BOX_CLASSES,
          "group-data-indeterminate:border-accent group-data-indeterminate:bg-accent",
        )}
      >
        <CheckIcon className="hidden size-4 group-data-selected:block" />
        <MinusIcon className="hidden size-4 group-data-indeterminate:block" />
      </span>
    </AriaCheckbox>
  );
}

function useSelectionLabels(): TableSelectionLabels | null {
  const { selectionMode, selectionBehavior } = useTableOptions();
  const labels = useContext(SelectionLabelsContext);
  return selectionMode === "multiple" && selectionBehavior === "toggle"
    ? labels
    : null;
}

export interface TableHeaderProps {
  /** The TableColumns. */
  readonly children: ReactNode;
}

export function TableHeader({ children }: TableHeaderProps) {
  const labels = useSelectionLabels();
  return (
    <AriaTableHeader className="border-b border-border-strong">
      {labels ? (
        <Column className={cx("w-0 px-3 py-2", FOCUS_INSIDE_CLASSES)}>
          <SelectionCheckbox label={labels.selectAll} />
        </Column>
      ) : null}
      {children}
    </AriaTableHeader>
  );
}

export interface TableColumnProps {
  /** Unique among the columns; a SortDescriptor's `column` is this id. */
  readonly id: string;
  /** The column's visible name. */
  readonly children: string;
  /** Whether the column's cells name their rows; one column must. */
  readonly isRowHeader?: boolean;
  /** Whether pressing the header sorts by this column. */
  readonly allowsSorting?: boolean;
  /** `end` for numbers and prices. Default `start`. */
  readonly align?: TableAlign;
}

function SortIcon({
  direction,
}: {
  readonly direction: SortDirection | undefined;
}) {
  if (direction === "ascending") return <ArrowUpIcon />;
  if (direction === "descending") return <ArrowDownIcon />;
  return <ArrowUpDownIcon className="size-4 text-fg-muted" />;
}

export function TableColumn({
  id,
  children,
  isRowHeader,
  allowsSorting = false,
  align = "start",
}: TableColumnProps) {
  const name = requireText(children, "A TableColumn name");
  return (
    <Column
      id={id}
      isRowHeader={isRowHeader}
      allowsSorting={allowsSorting}
      textValue={name}
      className={cx(
        "px-3 py-2 align-middle font-medium",
        ALIGN_CLASSES[align],
        allowsSorting && "cursor-default data-hovered:bg-surface",
        FOCUS_INSIDE_CLASSES,
      )}
    >
      {({ sortDirection }) =>
        allowsSorting ? (
          <span
            className={cx(
              "inline-flex min-h-6 items-center gap-1",
              align === "end" && "flex-row-reverse",
            )}
          >
            <span>{name}</span>
            <SortIcon direction={sortDirection} />
          </span>
        ) : (
          name
        )
      }
    </Column>
  );
}

export interface TableBodyProps {
  /** The TableRows. */
  readonly children: ReactNode;
  /** Shown in place of the rows when there are none, such as "No listings yet". */
  readonly emptyState?: ReactNode;
}

export function TableBody({ children, emptyState }: TableBodyProps) {
  return (
    <AriaTableBody
      renderEmptyState={
        emptyState
          ? () => <div className="px-3 py-4 text-fg-muted">{emptyState}</div>
          : undefined
      }
    >
      {children}
    </AriaTableBody>
  );
}

export interface TableRowProps {
  /** Unique among the rows; selection keys are these ids. */
  readonly id: string;
  /** The row's TableCells, one per column, in order. */
  readonly children: ReactNode;
}

export function TableRow({ id, children }: TableRowProps) {
  const labels = useSelectionLabels();
  return (
    <Row
      id={id}
      className={cx(
        "border-b border-border last:border-b-0 data-hovered:bg-surface data-selected:bg-surface",
        FOCUS_INSIDE_CLASSES,
      )}
    >
      {labels ? (
        <Cell className={cx("px-3 py-2 align-top", FOCUS_INSIDE_CLASSES)}>
          <SelectionCheckbox label={labels.select} />
        </Cell>
      ) : null}
      {children}
    </Row>
  );
}

export interface TableCellProps {
  readonly children: ReactNode;
  /** Match the column's `align`. Default `start`. */
  readonly align?: TableAlign;
}

export function TableCell({ children, align = "start" }: TableCellProps) {
  return (
    <Cell
      className={cx(
        "px-3 py-2 align-top",
        ALIGN_CLASSES[align],
        FOCUS_INSIDE_CLASSES,
      )}
    >
      {/* At most 320 px wide: the table is as wide as its content, so
          a long text wraps here instead of making one endless line. */}
      <div className="max-w-80 wrap-anywhere">{children}</div>
    </Cell>
  );
}
