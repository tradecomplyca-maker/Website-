"use client";

import { useMemo, useState } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  type Selection,
  type SortDescriptor,
} from "@/components/ui/table";
import type { Theme } from "@/lib/design-tokens";

import {
  STRESS_NAMES,
  formatCount,
  formatMoney,
} from "../../../../tests/fixtures/stress-content";
import { Demo } from "./demo";

// The Table (P0-12d) in the /dev/ui gallery. A client file, because the
// sortable demo keeps its sort order and selection in state, as a page
// would: Table itself sorts nothing. In the app a long list is sorted by
// the server, one page at a time. Like the rest of the gallery, the text is
// not translated.

interface ListingRow {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly version: string;
  readonly sales: number;
  /** Days since the last update. */
  readonly updated: number;
}

const LISTINGS: readonly ListingRow[] = [
  {
    id: "support-agent",
    name: "Support triage agent",
    status: "Live",
    version: "2.4.1",
    sales: 1_204,
    updated: 3,
  },
  {
    id: "spaced",
    name: STRESS_NAMES.spaced,
    status: "In review",
    version: "1.0.0",
    sales: 0,
    updated: 0,
  },
  {
    id: "postgres-mcp",
    name: "Postgres MCP server",
    status: "Live",
    version: "0.9.12",
    sales: 10_000,
    updated: 41,
  },
  {
    id: "unbroken",
    name: STRESS_NAMES.unbroken,
    status: "Draft",
    version: "0.1.0",
    sales: 7,
    updated: 120,
  },
];

const collator = new Intl.Collator("en-US", { numeric: true });

/** The rows in the order a sort descriptor asks for; a copy, never the original. */
function sortListings(
  rows: readonly ListingRow[],
  { column, direction }: SortDescriptor,
): ListingRow[] {
  const sign = direction === "descending" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const order =
      column === "sales"
        ? a.sales - b.sales
        : column === "updated"
          ? a.updated - b.updated
          : collator.compare(a.name, b.name);
    return order * sign;
  });
}

export function SortableTableDemo({ theme }: { readonly theme: Theme }) {
  const [sort, setSort] = useState<SortDescriptor>({
    column: "name",
    direction: "ascending",
  });
  const [selected, setSelected] = useState<Selection>(new Set());
  const rows = useMemo(() => sortListings(LISTINGS, sort), [sort]);
  const count = selected === "all" ? rows.length : selected.size;
  return (
    <Demo label="Sortable columns and row selection">
      <div data-demo="sortable-table">
        <Table
          label={`Your listings, ${theme} theme`}
          sortDescriptor={sort}
          onSortChange={setSort}
          selectionMode="multiple"
          selectionLabels={{ selectAll: "Select all", select: "Select" }}
          selectedKeys={selected}
          onSelectionChange={setSelected}
        >
          <TableHeader>
            <TableColumn id="name" isRowHeader allowsSorting>
              Name
            </TableColumn>
            <TableColumn id="status">Status</TableColumn>
            <TableColumn id="version">Version</TableColumn>
            <TableColumn id="sales" allowsSorting align="end">
              Sales
            </TableColumn>
            <TableColumn id="updated" allowsSorting align="end">
              Updated
            </TableColumn>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} id={row.id}>
                <TableCell>{row.name}</TableCell>
                <TableCell>{row.status}</TableCell>
                <TableCell>{row.version}</TableCell>
                <TableCell align="end">{formatCount(row.sales)}</TableCell>
                <TableCell align="end">
                  {row.updated === 0 ? "Today" : `${row.updated} days ago`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <output data-selected-count={count}>{count} selected</output>
      </div>
    </Demo>
  );
}

/** The twelve columns of a wide admin table. */
const WIDE_COLUMNS = [
  "Listing",
  "Seller",
  "Type",
  "Department",
  "Risk",
  "Top finding",
  "Version",
  "Price",
  "Sales",
  "Reviews",
  "Waiting",
  "Submitted",
] as const;

const WIDE_ROWS = [
  {
    id: "wide-1",
    cells: [
      STRESS_NAMES.spaced,
      STRESS_NAMES.unbroken,
      "MCP server",
      "Developer tools",
      "Medium",
      "Reads files outside its folder",
      "3.12.0",
      formatMoney({ amountMinor: BigInt(9_999_999), currency: "USD" }),
      formatCount(10_000),
      formatCount(10_000),
      "2 days",
      "2026-12-02",
    ],
  },
  {
    id: "wide-2",
    cells: [
      STRESS_NAMES.wide,
      "Northwind Automation Labs",
      "AI agent",
      "Customer support",
      "Low",
      "None",
      "1.0.0",
      formatMoney({ amountMinor: BigInt(0), currency: "USD" }),
      formatCount(0),
      formatCount(0),
      "1 hour",
      "2026-12-04",
    ],
  },
] as const;

/** The columns that hold numbers, prices and dates, aligned at the end. */
const END_ALIGNED = new Set<string>([
  "Version",
  "Price",
  "Sales",
  "Reviews",
  "Waiting",
  "Submitted",
]);

export function WideTableDemo({ theme }: { readonly theme: Theme }) {
  return (
    <Demo label="Twelve columns scroll sideways inside the table's box">
      <div data-demo="wide-table">
        <Table label={`Review queue, ${theme} theme`}>
          <TableHeader>
            {WIDE_COLUMNS.map((column, index) => (
              <TableColumn
                key={column}
                id={column}
                isRowHeader={index === 0}
                align={END_ALIGNED.has(column) ? "end" : "start"}
              >
                {column}
              </TableColumn>
            ))}
          </TableHeader>
          <TableBody>
            {WIDE_ROWS.map((row) => (
              <TableRow key={row.id} id={row.id}>
                {row.cells.map((cell, index) => (
                  <TableCell
                    key={WIDE_COLUMNS[index]}
                    align={
                      END_ALIGNED.has(WIDE_COLUMNS[index] ?? "")
                        ? "end"
                        : "start"
                    }
                  >
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Demo>
  );
}

export function EmptyTableDemo({ theme }: { readonly theme: Theme }) {
  return (
    <Demo label="No rows">
      <Table label={`Orders, ${theme} theme`}>
        <TableHeader>
          <TableColumn id="order" isRowHeader>
            Order
          </TableColumn>
          <TableColumn id="total" align="end">
            Total
          </TableColumn>
        </TableHeader>
        <TableBody emptyState="No orders yet.">{[]}</TableBody>
      </Table>
    </Demo>
  );
}
