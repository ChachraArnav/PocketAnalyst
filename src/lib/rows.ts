import type { Row } from "./types";

/** Arrow table to plain rows: BigInts become numbers, dates stay Dates. */
export function toRows(table: {
  toArray(): { toJSON(): Record<string, unknown> }[];
  schema?: { fields: { name: string; type: unknown }[] };
}): Row[] {
  // Arrow hands dates and timestamps over as epoch milliseconds; make them Dates.
  const dates = new Set((table.schema?.fields ?? []).filter((f) => /^(Date|Timestamp)/.test(String(f.type))).map((f) => f.name));
  return table.toArray().map((r) => {
    const o = r.toJSON();
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === "bigint") o[k] = Number(v);
      if (dates.has(k) && (typeof o[k] === "number")) o[k] = new Date(o[k] as number);
    }
    return o;
  });
}
