import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  COMMON_PROPERTIES,
  DEVICE_TYPES,
  EVENT_CATALOG,
} from "@/server/analytics";

// The analytics catalog is written by hand from docs/EVENTS.md (P10-07,
// D-034). This test reads the document's tables and fails when the two
// differ: an event, a property, its order or a listed value added to one
// and not the other.

const EVENTS_MD = readFileSync(
  path.resolve(import.meta.dirname, "../../docs/EVENTS.md"),
  "utf8",
);

interface DocumentedEvent {
  readonly name: string;
  readonly sentFrom: string;
  /** Property names in order, with the values listed in brackets, if any. */
  readonly properties: readonly {
    readonly name: string;
    readonly values: readonly string[] | null;
  }[];
}

/** The cells of a Markdown table row, trimmed. */
function cells(line: string): string[] {
  return line
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
}

/** The rows of every table whose header row is exactly `header`. */
function tableRows(markdown: string, header: string): string[][] {
  const lines = markdown.split("\n");
  const rows: string[][] = [];
  lines.forEach((line, index) => {
    if (line.trim() !== header) return;
    // Skip the header and the |---| line under it; stop at the first non-row.
    for (let next = index + 2; next < lines.length; next += 1) {
      const row = lines[next]?.trim() ?? "";
      if (!row.startsWith("|")) break;
      rows.push(cells(row));
    }
  });
  return rows;
}

function documentedEvents(): DocumentedEvent[] {
  return tableRows(EVENTS_MD, "| Event | Sent from | Properties |").map(
    ([eventCell = "", sentFrom = "", propertiesCell = ""]) => {
      const name = /^`([a-z_]+)`/.exec(eventCell)?.[1];
      if (name === undefined) throw new Error(`No event name in ${eventCell}`);
      const properties = [
        ...propertiesCell.matchAll(/`([a-z_]+)`(?:\s*\(([^)]*)\))?/g),
      ].map((match) => ({
        name: match[1] ?? "",
        values:
          match[2] === undefined
            ? null
            : match[2].split(",").map((value) => value.trim()),
      }));
      return { name, sentFrom, properties };
    },
  );
}

describe("the analytics catalog", () => {
  const events = documentedEvents();
  const serverEvents = events.filter(({ sentFrom }) => sentFrom === "server");

  it("finds the document's events", () => {
    expect(events.length).toBeGreaterThanOrEqual(25);
    expect(serverEvents.length).toBeGreaterThanOrEqual(20);
    for (const { sentFrom } of events) {
      expect(["server", "browser"]).toContain(sentFrom);
    }
  });

  it("has exactly the events sent from the server, in the same order", () => {
    expect(Object.keys(EVENT_CATALOG)).toEqual(
      serverEvents.map(({ name }) => name),
    );
  });

  it("leaves browser events to their own task", () => {
    for (const { name, sentFrom } of events) {
      if (sentFrom === "browser")
        expect(EVENT_CATALOG).not.toHaveProperty(name);
    }
  });

  it.each(serverEvents.map((event) => [event.name, event] as const))(
    "%s has exactly the documented properties and values",
    (name, documented) => {
      const entry = Object.entries(EVENT_CATALOG).find(([key]) => key === name);
      const specs: Readonly<
        Record<string, { kind: string; values?: unknown }>
      > = entry?.[1].properties ?? {};
      expect(Object.keys(specs)).toEqual(
        documented.properties.map((property) => property.name),
      );
      for (const property of documented.properties) {
        const spec = specs[property.name];
        if (property.values === null) {
          // A property the document lists no values for can't be a closed list here.
          expect(spec?.kind).not.toBe("enum");
        } else {
          expect(spec).toEqual({ kind: "enum", values: property.values });
        }
      }
    },
  );

  it("fills in exactly the properties every event carries", () => {
    const rows = tableRows(EVENTS_MD, "| Property | Type | Notes |");
    expect(COMMON_PROPERTIES).toEqual(
      rows.map(([name = ""]) => /^`([a-z_]+)`$/.exec(name)?.[1]),
    );
    const deviceType = rows.find(([name]) => name === "`device_type`");
    const listed = [...(deviceType?.[1] ?? "").matchAll(/`([a-z]+)`/g)].map(
      (match) => match[1],
    );
    expect(DEVICE_TYPES).toEqual(listed);
  });
});
