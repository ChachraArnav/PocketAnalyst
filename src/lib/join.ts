import { fmt } from "./format";
import { q } from "./sql";
import type { Db } from "./types";

/** A pair of columns the two tables could be joined on, with how well they match. */
export interface JoinKey {
  left: string;
  right: string;
  /** Share of rows in `data` that find a match (0 to 1). */
  matched: number;
  /** Most rows in `extra` that share one key value; above 1 the join adds rows. */
  fanout: number;
  rowsAfter: number;
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
/** Keys compare as trimmed, lower-case text, so "West " and "west" still meet. */
const norm = (t: string, c: string) => `lower(trim(CAST(${t}.${q(c)} AS VARCHAR)))`;

async function columns(db: Db, table: string) {
  return (await db.query(`SELECT column_name AS c, data_type AS t FROM information_schema.columns WHERE table_name = '${table}' ORDER BY ordinal_position`)).map((r) => ({
    name: String(r.c),
    type: String(r.t),
  }));
}

/** Finds the columns the loaded table and a second table `extra` can be joined on, best first. */
export async function findKeys(db: Db): Promise<JoinKey[]> {
  const left = (await columns(db, "data")).filter((c) => !/^(double|float|real|decimal)/i.test(c.type));
  const right = (await columns(db, "extra")).filter((c) => !/^(double|float|real|decimal)/i.test(c.type));
  const [{ n }] = await db.query("SELECT count(*) AS n FROM data");
  const total = num(n);
  const keys: JoinKey[] = [];
  for (const r of right.slice(0, 12)) {
    for (const l of left.slice(0, 24)) {
      const [m] = await db.query(
        `SELECT count(*) FILTER (WHERE ${norm("d", l.name)} IN (SELECT ${norm("e", r.name)} FROM extra e)) AS hit FROM data d`,
      );
      const matched = total ? num(m.hit) / total : 0;
      if (matched < 0.3) continue;
      const [f] = await db.query(`SELECT max(c) AS fan FROM (SELECT count(*) AS c FROM extra e GROUP BY ${norm("e", r.name)})`);
      const [a] = await db.query(`SELECT count(*) AS n FROM data d LEFT JOIN extra e ON ${norm("d", l.name)} = ${norm("e", r.name)}`);
      keys.push({ left: l.name, right: r.name, matched, fanout: num(f.fan), rowsAfter: num(a.n) });
    }
  }
  const sameName = (k: JoinKey) => (k.left.toLowerCase() === k.right.toLowerCase() ? 1 : 0);
  return keys.sort((a, b) => b.matched - a.matched || (a.fanout === 1 ? 0 : 1) - (b.fanout === 1 ? 0 : 1) || sameName(b) - sameName(a));
}

/** SQL that adds the second file's columns to every row, keeping rows with no match. Clashing names get the file's name added. */
export async function joinSql(db: Db, key: JoinKey, otherName: string): Promise<string> {
  const mine = new Set((await columns(db, "data")).map((c) => c.name.toLowerCase()));
  const tag = otherName.replace(/\.[a-z]+$/i, "");
  const extra = (await columns(db, "extra")).filter((c) => c.name !== key.right);
  const pick = extra.map((c) => `e.${q(c.name)}${mine.has(c.name.toLowerCase()) ? ` AS ${q(`${c.name} (${tag})`)}` : ""}`);
  return `CREATE OR REPLACE TABLE data AS
SELECT d.*${pick.length ? `, ${pick.join(", ")}` : ""}
FROM data d LEFT JOIN extra e ON ${norm("d", key.left)} = ${norm("e", key.right)}`;
}

export function describe(key: JoinKey, rowsBefore: number): string {
  const pct = Math.round(key.matched * 100);
  const grow = key.rowsAfter > rowsBefore ? ` Some values appear more than once in the second file, so the table grows from ${fmt(rowsBefore)} to ${fmt(key.rowsAfter)} rows.` : "";
  return `${pct}% of rows find a match.${grow}`;
}
