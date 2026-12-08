import { fmt, label, pct, periodLabel } from "./format";
import { q } from "./sql";
import type { Column, Db, Insight, Profile, Series } from "./types";

type Grain = "day" | "month" | "year";
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Names that usually mean "add these up" rather than "average these". */
const ADDITIVE = /(count|total|amount|sales|revenue|generation|deaths|quantity|qty|units|cases|visits|orders|spend|cost)/i;

/** Numeric columns worth charting: not ids, not near-constant. */
export function measures(p: Profile): Column[] {
  return p.columns.filter((c) => c.kind === "number" && c.distinct > 2 && c.nullPct < 90);
}

export function categories(p: Profile, max = 25): Column[] {
  return p.columns
    .filter((c) => c.kind === "category" && c.distinct >= 2 && c.distinct <= max)
    .sort((a, b) => a.nullPct - b.nullPct || a.distinct - b.distinct);
}

/**
 * The grain for a time column: never finer than the data itself (monthly data
 * stays monthly), and coarse enough for a readable line (at most `cap` points).
 */
export async function pickGrain(db: Db, time: string, cap = 120): Promise<Grain> {
  const c = q(time);
  const [r] = await db.query(
    `SELECT count(DISTINCT date_trunc('day', ${c})) AS d, count(DISTINCT date_trunc('month', ${c})) AS m,
       count(*) FILTER (WHERE day(${c}) <> 1) AS not_first_day,
       count(*) FILTER (WHERE month(${c}) <> 1 OR day(${c}) <> 1) AS not_new_year
     FROM data WHERE ${c} IS NOT NULL`,
  );
  if ((n(r.not_new_year) ?? 1) === 0) return "year";
  if ((n(r.not_first_day) ?? 1) === 0) return (n(r.m) ?? 0) <= cap ? "month" : "year";
  if ((n(r.d) ?? 0) <= cap) return "day";
  if ((n(r.m) ?? 0) <= cap) return "month";
  return "year";
}

/** Lag-1 autocorrelation: near 1 for a smooth line, near 0 for noise. */
export function lag1(values: (number | null)[]): number {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 3) return -1;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  let num = 0,
    den = 0;
  for (let i = 0; i < v.length; i++) {
    den += (v[i] - mean) ** 2;
    if (i) num += (v[i] - mean) * (v[i - 1] - mean);
  }
  return den ? num / den : -1;
}

async function trend(db: Db, p: Profile): Promise<Insight | null> {
  const time = p.columns.find((c) => c.kind === "time");
  const ms = measures(p);
  if (!time || ms.length === 0) return null;
  const grain = await pickGrain(db, time.name);
  const t = `date_trunc('${grain}', ${q(time.name)})`;

  // Panel data (one row per period per category, like generation by source by
  // year) becomes one line per category.
  for (const cat of categories(p, 6)) {
    const m = ms.find((x) => x.name !== cat.name);
    if (!m) break;
    const [dup] = await db.query(
      `SELECT max(c) AS c FROM (SELECT count(*) AS c FROM data GROUP BY ${t}, ${q(cat.name)})`,
    );
    if ((n(dup.c) ?? 2) > 1) continue;
    const sql = `SELECT strftime(${t}, '%Y-%m-%d') AS period, ${q(cat.name)} AS series, sum(${q(m.name)}) AS value
FROM data WHERE ${q(time.name)} IS NOT NULL GROUP BY 1, 2 ORDER BY 1`;
    const rows = await db.query(sql);
    const periods = [...new Set(rows.map((r) => String(r.period)))];
    const names = [...new Set(rows.map((r) => String(r.series)))];
    const series: Series[] = names.map((name) => ({
      name,
      values: periods.map((per) => n(rows.find((r) => String(r.period) === per && String(r.series) === name)?.value)),
    }));
    const change = series
      .map((s) => {
        const first = s.values.find((v) => v !== null) ?? null;
        const last = [...s.values].reverse().find((v) => v !== null) ?? null;
        return { s, first, last, delta: first !== null && last !== null ? last - first : 0 };
      })
      .sort((a, b) => b.delta - a.delta);
    const top = change[0];
    return {
      id: "trend",
      title: `${top.s.name} grew the most, from ${fmt(top.first)} to ${fmt(top.last)} ${label(m.name)}.`,
      note: `${label(m.name)} by ${label(cat.name)}, per ${grain}, ${periodLabel(periods[0], grain)} to ${periodLabel(periods.at(-1), grain)}.`,
      chart: { kind: "line", x: periods.map((x) => periodLabel(x, grain)), series, yLabel: label(m.name) },
      sql,
      drill: { time: time.name, grain, measure: m.name, agg: "sum", periods },
    };
  }

  // Pick the measure whose line tells the clearest story: the smoothest one
  // over time (highest lag-1 autocorrelation of its per-period values).
  const cand = ms.slice(0, 8);
  const shape = await db.query(
    `SELECT ${cand.map((c, i) => `avg(${q(c.name)}) AS m${i}`).join(", ")} FROM data WHERE ${q(time.name)} IS NOT NULL GROUP BY ${t} ORDER BY ${t}`,
  );
  const smoothness = cand.map((_, i) => lag1(shape.map((r) => n(r[`m${i}`]))));
  const m = cand[smoothness.indexOf(Math.max(...smoothness))];
  const [native] = await db.query(`SELECT max(c) AS c FROM (SELECT count(*) AS c FROM data GROUP BY ${t})`);
  const agg = (n(native.c) ?? 2) <= 1 || ADDITIVE.test(m.name) ? "sum" : "avg";
  const sql = `SELECT strftime(${t}, '%Y-%m-%d') AS period, ${agg}(${q(m.name)}) AS value
FROM data WHERE ${q(time.name)} IS NOT NULL GROUP BY 1 ORDER BY 1`;
  const rows = await db.query(sql);
  if (rows.length < 3) return null;
  const values = rows.map((r) => n(r.value));
  let peak = 0;
  values.forEach((v, i) => {
    if (v !== null && (values[peak] === null || v > (values[peak] as number))) peak = i;
  });
  const first = values.find((v) => v !== null) ?? 0;
  const last = [...values].reverse().find((v) => v !== null) ?? 0;
  const change = first ? ((last - first) / Math.abs(first)) * 100 : 0;
  const what = `${agg === "avg" ? "average " : ""}${label(m.name)}`;
  return {
    id: "trend",
    title: `${what[0].toUpperCase()}${what.slice(1)} peaked in ${periodLabel(rows[peak].period, grain)} at ${fmt(values[peak])}.`,
    note: `Per ${grain}. From the first ${grain} to the last it ${change >= 0 ? "rose" : "fell"} ${pct(Math.abs(change))}.`,
    chart: { kind: "line", x: rows.map((r) => periodLabel(r.period, grain)), series: [{ name: label(m.name), values }], yLabel: what },
    sql,
    drill: { time: time.name, grain, measure: m.name, agg, periods: rows.map((r) => String(r.period)) },
  };
}

async function breakdown(db: Db, p: Profile): Promise<Insight | null> {
  const cat = categories(p)[0];
  if (!cat) return null;
  const m = measures(p).find((x) => ADDITIVE.test(x.name));
  const expr = m ? `sum(${q(m.name)})` : "count(*)";
  const what = m ? label(m.name) : "rows";
  const sql = `SELECT coalesce(CAST(${q(cat.name)} AS VARCHAR), '(blank)') AS category, ${expr} AS value
FROM data GROUP BY 1 ORDER BY 2 DESC`;
  const rows = await db.query(sql);
  if (rows.length < 2) return null;
  const top = rows.slice(0, 9);
  const rest = rows.slice(9).reduce((s, r) => s + (n(r.value) ?? 0), 0);
  const cats = top.map((r) => String(r.category));
  const vals = top.map((r) => n(r.value) ?? 0);
  if (rest > 0) {
    cats.push("Other");
    vals.push(rest);
  }
  const total = rows.reduce((s, r) => s + (n(r.value) ?? 0), 0);
  const share = total ? (vals[0] / total) * 100 : 0;
  return {
    id: "breakdown",
    title: m
      ? `${cats[0]} makes up ${pct(share)} of all ${what}.`
      : `${cats[0]} is the most common ${label(cat.name)}, ${pct(share)} of all rows.`,
    note: `${m ? `Total ${what}` : "Number of rows"} per ${label(cat.name)}${rest > 0 ? ", smallest grouped as Other" : ""}.`,
    chart: { kind: "bar", categories: cats, values: vals, valueLabel: m ? what : "Rows" },
    sql,
  };
}

async function distribution(db: Db, p: Profile): Promise<Insight | null> {
  // The second most varied measure, so this card doesn't repeat the trend's column.
  const ranked = measures(p).filter((c) => c.distinct > 10).sort((a, b) => b.distinct - a.distinct);
  const m = ranked[1] ?? ranked[0];
  if (!m) return null;
  const c = q(m.name);
  const [s] = await db.query(
    `SELECT min(${c}) AS lo, max(${c}) AS hi, quantile_cont(${c}, 0.25) AS q1, quantile_cont(${c}, 0.75) AS q3 FROM data`,
  );
  const lo = n(s.lo) ?? 0,
    hi = n(s.hi) ?? 0,
    q1 = n(s.q1) ?? 0,
    q3 = n(s.q3) ?? 0;
  if (hi <= lo) return null;
  const bins = 24;
  const w = (hi - lo) / bins;
  const iqr = q3 - q1;
  const sql = `SELECT least(${bins - 1}, floor((${c} - ${lo}) / ${w}))::INTEGER AS bin, count(*) AS count
FROM data WHERE ${c} IS NOT NULL GROUP BY 1 ORDER BY 1`;
  const rows = await db.query(sql);
  const counts = Array.from({ length: bins }, (_, i) => n(rows.find((r) => n(r.bin) === i)?.count) ?? 0);
  const [o] = await db.query(
    `SELECT count(*) AS k FROM data WHERE ${c} < ${q1 - 1.5 * iqr} OR ${c} > ${q3 + 1.5 * iqr}`,
  );
  const outliers = n(o.k) ?? 0;
  return {
    id: "distribution",
    title: `Half of all ${label(m.name)} values sit between ${fmt(q1)} and ${fmt(q3)}.`,
    note:
      outliers > 0
        ? `${fmt(outliers)} ${outliers === 1 ? "value is" : "values are"} unusually far from the rest (outside 1.5× the middle range).`
        : "Nothing unusually far from the rest.",
    chart: {
      kind: "hist",
      bins: counts.map((count, i) => ({ from: lo + i * w, to: lo + (i + 1) * w, count })),
      label: label(m.name),
    },
    sql,
  };
}

/** Pearson correlation for every pair of measures, in one query. */
async function correlations(db: Db, cols: Column[]) {
  const pairs: [number, number][] = [];
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) pairs.push([i, j]);
  if (!pairs.length) return { pairs, r: [] as (number | null)[] };
  const sql = `SELECT ${pairs.map(([i, j], k) => `corr(${q(cols[i].name)}, ${q(cols[j].name)}) AS r${k}`).join(", ")} FROM data`;
  const [row] = await db.query(sql);
  return { pairs, r: pairs.map((_, k) => n(row[`r${k}`])), sql };
}

async function relationships(db: Db, p: Profile): Promise<Insight[]> {
  const cols = measures(p).filter((c) => c.distinct > 10).slice(0, 8);
  if (cols.length < 2) return [];
  const { pairs, r, sql: corrSql } = await correlations(db, cols);
  const out: Insight[] = [];
  let best = -1;
  r.forEach((v, k) => {
    if (v !== null && Math.abs(v) < 0.999 && (best < 0 || Math.abs(v) > Math.abs(r[best] as number))) best = k;
  });
  if (best >= 0 && Math.abs(r[best] as number) >= 0.3) {
    const [i, j] = pairs[best];
    const a = cols[i].name,
      b = cols[j].name,
      v = r[best] as number;
    const sql = `SELECT ${q(a)} AS x, ${q(b)} AS y FROM data WHERE ${q(a)} IS NOT NULL AND ${q(b)} IS NOT NULL USING SAMPLE reservoir(1500 ROWS) REPEATABLE (42)`;
    const rows = await db.query(sql);
    out.push({
      id: "relationship",
      title: `${label(a)} and ${label(b)} ${v > 0 ? "rise and fall together" : "move in opposite directions"} (r = ${v.toFixed(2)}).`,
      note: "The strongest link between two columns. It shows they move together, not that one causes the other.",
      chart: { kind: "scatter", points: rows.map((row) => [n(row.x) ?? 0, n(row.y) ?? 0]), xLabel: label(a), yLabel: label(b) },
      sql,
    });
  }
  if (cols.length >= 3 && corrSql) {
    const matrix = cols.map((_, i) =>
      cols.map((__, j) => {
        if (i === j) return 1;
        const k = pairs.findIndex(([a, b]) => (a === i && b === j) || (a === j && b === i));
        return r[k] ?? 0;
      }),
    );
    out.push({
      id: "correlations",
      title: "How every number column relates to the others.",
      note: "Correlation from -1 (opposite) through 0 (unrelated) to 1 (together).",
      chart: { kind: "heatmap", labels: cols.map((c) => label(c.name)), matrix },
      sql: corrSql,
    });
  }
  return out;
}

/**
 * The automatic report: every finding is computed by a query on the data, and
 * the query is kept with it. Each step is independent; one failing skips only
 * that card.
 */
export async function buildInsights(db: Db, p: Profile): Promise<Insight[]> {
  const up = (t: string) => t[0].toUpperCase() + t.slice(1);
  const cap = (i: Insight) => ({ ...i, title: up(i.title), note: up(i.note) });
  const steps = [trend, breakdown, distribution];
  const out: Insight[] = [];
  for (const step of steps) {
    try {
      const insight = await step(db, p);
      if (insight) out.push(insight);
    } catch (error) {
      console.warn(`Skipped the ${step.name} chart`, error);
    }
  }
  try {
    out.push(...(await relationships(db, p)));
  } catch (error) {
    console.warn("Skipped the relationship charts", error);
  }
  return out.map(cap);
}
