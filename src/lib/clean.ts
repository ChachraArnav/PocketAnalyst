import { fmt } from "./format";
import { q } from "./sql";
import type { Db } from "./types";

/** One problem found in the table, with the exact SQL that fixes it. */
export interface Issue {
  id: string;
  column: string | null;
  title: string;
  detail: string;
  examples: string[];
  fix: string;
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Date formats people actually type, most common first. */
const DATE_FORMATS = ["%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%Y/%m/%d", "%d-%m-%Y", "%m-%d-%Y", "%b %d, %Y", "%d %b %Y", "%B %d, %Y", "%m/%d/%y", "%d/%m/%y"];
/** Strips the things that stop "$1,234.50" or "12 %" reading as a number. */
const numeric = (c: string) => `try_cast(regexp_replace(trim(${c}), '[$€£,%\\s]', '', 'g') AS DOUBLE)`;

async function textColumns(db: Db): Promise<string[]> {
  const rows = await db.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'data' ORDER BY ordinal_position");
  return rows.filter((r) => /^varchar|^text|^string/i.test(String(r.data_type))).map((r) => String(r.column_name));
}

/** Looks for the usual mess: duplicates, stray spaces, spelling variants, blanks, and numbers or dates stored as text. */
export async function findIssues(db: Db): Promise<Issue[]> {
  const issues: Issue[] = [];
  const [{ total, uniq }] = await db.query("SELECT (SELECT count(*) FROM data) AS total, (SELECT count(*) FROM (SELECT DISTINCT * FROM data)) AS uniq");
  const dups = num(total) - num(uniq);
  if (dups > 0) {
    issues.push({
      id: "duplicates",
      column: null,
      title: `${fmt(dups)} duplicate ${dups === 1 ? "row" : "rows"}`,
      detail: "These rows are exact copies of another row, so they would be counted twice in every total.",
      examples: [],
      fix: "CREATE OR REPLACE TABLE data AS SELECT DISTINCT * FROM data",
    });
  }

  for (const name of await textColumns(db)) {
    const c = q(name);
    const [s] = await db.query(
      `SELECT count(${c}) AS filled,
         count(*) FILTER (WHERE ${c} IS NOT NULL AND trim(${c}) = '') AS blank,
         count(*) FILTER (WHERE ${c} <> trim(${c}) AND trim(${c}) <> '') AS spaced,
         count(*) FILTER (WHERE trim(${c}) <> '' AND ${numeric(c)} IS NOT NULL) AS numbers,
         count(DISTINCT ${c}) AS distinct_values
       FROM data`,
    );
    const filled = num(s.filled) - num(s.blank);
    if (filled === 0) continue;

    if (num(s.blank) > 0) {
      issues.push({
        id: `blank:${name}`,
        column: name,
        title: `${fmt(num(s.blank))} empty ${num(s.blank) === 1 ? "value" : "values"} in ${name}`,
        detail: "Cells that hold only spaces or nothing. Marking them as missing keeps them out of counts and averages.",
        examples: [],
        fix: `UPDATE data SET ${c} = NULL WHERE trim(${c}) = ''`,
      });
    }

    // Numbers stored as text, like "$1,234.50".
    if (num(s.numbers) / filled >= 0.95) {
      const ex = await db.query(`SELECT DISTINCT ${c} AS v FROM data WHERE ${c} IS NOT NULL AND trim(${c}) <> '' LIMIT 3`);
      issues.push({
        id: `number:${name}`,
        column: name,
        title: `${name} holds numbers stored as text`,
        detail: "Text can't be added up or averaged. Converting strips currency signs, commas and percent signs.",
        examples: ex.map((r) => String(r.v)),
        fix: `CREATE OR REPLACE TABLE data AS SELECT * REPLACE (${numeric(c)} AS ${c}) FROM data`,
      });
      continue;
    }

    // Dates stored as text: pick the format that reads the most values.
    const tries = await db.query(
      `SELECT ${DATE_FORMATS.map((f, i) => `count(*) FILTER (WHERE try_strptime(trim(${c}), ${lit(f)}) IS NOT NULL) AS f${i}`).join(", ")} FROM data WHERE trim(${c}) <> ''`,
    );
    const hits = DATE_FORMATS.map((_, i) => num(tries[0][`f${i}`]));
    const best = hits.indexOf(Math.max(...hits));
    if (hits[best] / filled >= 0.95) {
      const fmtStr = DATE_FORMATS[best];
      const ex = await db.query(`SELECT DISTINCT ${c} AS v FROM data WHERE trim(${c}) <> '' LIMIT 3`);
      const ambiguous = (fmtStr === "%m/%d/%Y" && hits[2] === hits[1]) || (fmtStr === "%m/%d/%y" && hits[10] === hits[9]);
      issues.push({
        id: `date:${name}`,
        column: name,
        title: `${name} holds dates stored as text`,
        detail: `Read as ${fmtStr.replace("%Y", "year").replace("%y", "year").replace("%m", "month").replace("%d", "day").replace("%b", "month name").replace("%B", "month name")}${ambiguous ? ". Every day here is 12 or less, so month and day could be the other way round: check a known date after fixing" : ""}. Real dates make trends and the “why did it change” breakdown possible.`,
        examples: ex.map((r) => String(r.v)),
        fix: `CREATE OR REPLACE TABLE data AS SELECT * REPLACE (CAST(try_strptime(trim(${c}), ${lit(fmtStr)}) AS DATE) AS ${c}) FROM data`,
      });
      continue;
    }

    // Spelling variants: the same value with different case or spaces.
    const variants = await db.query(
      `SELECT lower(trim(${c})) AS k, string_agg(DISTINCT ${c}, chr(31)) AS forms, count(*) AS n
       FROM data WHERE trim(${c}) <> '' GROUP BY 1 HAVING count(DISTINCT ${c}) > 1 ORDER BY n DESC LIMIT 50`,
    );
    if (variants.length && num(s.distinct_values) <= 500) {
      const rows = variants.reduce((t, v) => t + num(v.n), 0);
      issues.push({
        id: `variants:${name}`,
        column: name,
        title: `${variants.length} ${variants.length === 1 ? "value is" : "values are"} spelled more than one way in ${name}`,
        detail: `Different capitals or spaces make one value count as separate groups. Each is changed to its most common spelling, across ${fmt(rows)} rows.`,
        examples: variants.slice(0, 3).map((v) => String(v.forms).split("\u001f").map((f) => `“${f}”`).join(" / ")),
        fix: `UPDATE data SET ${c} = canon.form FROM (
  SELECT k, arg_max(form, n) AS form FROM (
    SELECT lower(trim(${c})) AS k, trim(${c}) AS form, count(*) AS n FROM data WHERE trim(${c}) <> '' GROUP BY 1, 2
  ) GROUP BY k
) AS canon WHERE lower(trim(data.${c})) = canon.k`,
      });
      continue;
    }

    if (num(s.spaced) > 0) {
      issues.push({
        id: `spaces:${name}`,
        column: name,
        title: `${fmt(num(s.spaced))} ${num(s.spaced) === 1 ? "value has" : "values have"} extra spaces in ${name}`,
        detail: "Spaces at the start or end make “West” and “West ” look like different things.",
        examples: [],
        fix: `UPDATE data SET ${c} = trim(${c})`,
      });
    }
  }
  return issues;
}

let undoCount = 0;
const undoStack: string[] = [];

/** Applies one or more fixes as a single step, keeping a copy of the table so the step can be undone. */
export async function applyFix(db: Db, fixes: Issue | Issue[]): Promise<void> {
  const copy = `data_before_${++undoCount}`;
  await db.query(`CREATE OR REPLACE TABLE ${copy} AS SELECT * FROM data`);
  try {
    for (const f of Array.isArray(fixes) ? fixes : [fixes]) await db.query(f.fix);
  } catch (e) {
    await db.query(`CREATE OR REPLACE TABLE data AS SELECT * FROM ${copy}`);
    await db.query(`DROP TABLE ${copy}`);
    throw e;
  }
  undoStack.push(copy);
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

/** Puts the table back the way it was before the last fix. */
export async function undoFix(db: Db): Promise<void> {
  const copy = undoStack.pop();
  if (!copy) return;
  await db.query(`CREATE OR REPLACE TABLE data AS SELECT * FROM ${copy}`);
  await db.query(`DROP TABLE ${copy}`);
}

/** Forgets the undo history, for when a new file is opened. */
export async function resetUndo(db: Db): Promise<void> {
  while (undoStack.length) await db.query(`DROP TABLE IF EXISTS ${undoStack.pop()}`);
}
