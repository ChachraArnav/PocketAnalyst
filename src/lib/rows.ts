import type { Row } from "./types";

/** Arrow table to plain rows: BigInts become numbers, dates stay Dates. */
export function toRows(table: { toArray(): { toJSON(): Record<string, unknown> }[] }): Row[] {
  return table.toArray().map((r) => {
    const o = r.toJSON();
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === "bigint") o[k] = Number(v);
    }
    return o;
  });
}
