import { q } from "./sql";
import type { Column, Db, Kind, Profile } from "./types";

const NUMERIC = /^(tinyint|smallint|integer|bigint|hugeint|utinyint|usmallint|uinteger|ubigint|float|double|real|decimal)/i;
const TIME = /^(date|timestamp|time)/i;

/** What a column is for, from its DuckDB type, cardinality and name. */
export function classify(type: string, distinct: number, rows: number, name: string): Kind {
  if (TIME.test(type)) return "time";
  if (NUMERIC.test(type)) {
    // A unique integer per row named like an id is a label, not a measure.
    if (/(^|_)id$|^id/i.test(name) && distinct >= rows * 0.95) return "text";
    return "number";
  }
  if (/^bool/i.test(type)) return "category";
  if (distinct <= Math.max(25, Math.min(60, rows * 0.05)) && distinct < rows) return "category";
  return "text";
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

/** Row count and one line per column, from DuckDB's SUMMARIZE. */
export async function profile(db: Db): Promise<Profile> {
  const [{ n }] = await db.query("SELECT count(*) AS n FROM data");
  const rows = num(n);
  const summary = await db.query("SUMMARIZE data");
  const columns: Column[] = summary.map((s) => {
    const name = String(s.column_name);
    const type = String(s.column_type);
    const distinct = Math.min(num(s.approx_unique), rows);
    return {
      name,
      type,
      kind: classify(type, distinct, rows, name),
      distinct,
      nullPct: num(s.null_percentage),
      min: s.min === null || s.min === undefined ? null : String(s.min),
      max: s.max === null || s.max === undefined ? null : String(s.max),
    };
  });
  return { rows, columns };
}

/** The first rows, for the data preview. */
export async function preview(db: Db, limit = 50) {
  return db.query(`SELECT * FROM data LIMIT ${limit}`);
}

/** Up to three example values per column, for the model's prompt. */
export async function examples(db: Db, columns: Column[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const c of columns) {
    const rows = await db.query(`SELECT DISTINCT ${q(c.name)} AS v FROM data WHERE ${q(c.name)} IS NOT NULL LIMIT 3`);
    out[c.name] = rows.map((r) => String(r.v));
  }
  return out;
}
