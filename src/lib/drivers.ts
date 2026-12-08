import { categories } from "./insights";
import { fmt, label, periodLabel } from "./format";
import { q } from "./sql";
import type { Db, Drill, Profile } from "./types";

/** One group's part in a change between two periods. */
export interface Part {
  group: string;
  before: number | null;
  after: number | null;
  /** How much of the total change this group accounts for; the parts add up to `change`. */
  contribution: number;
}

export interface Breakdown {
  column: string;
  parts: Part[];
  /** Share of the change (0 to 1) explained by the biggest part moving the same way. */
  score: number;
  sql: string;
}

export interface Explanation {
  from: string;
  to: string;
  before: number;
  after: number;
  change: number;
  /** One breakdown per category column, the most telling first. */
  breakdowns: Breakdown[];
  headline: string;
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

/**
 * Splits a change in a total or an average into exact parts per group.
 * For a sum, each group's part is its own change. For an average it is a
 * shift-share split: how much the group's own average moved (weighted by its
 * new share of rows), plus how much its share of rows moved relative to the
 * old overall average. Either way the parts add up to the total change.
 */
export function decompose(
  rows: { group: string; sumA: number; nA: number; sumB: number; nB: number }[],
  agg: "sum" | "avg",
): { before: number; after: number; parts: Part[] } {
  const NA = rows.reduce((s, r) => s + r.nA, 0);
  const NB = rows.reduce((s, r) => s + r.nB, 0);
  const SA = rows.reduce((s, r) => s + r.sumA, 0);
  const SB = rows.reduce((s, r) => s + r.sumB, 0);
  const avgA = NA ? SA / NA : 0;
  const parts = rows.map((r) => {
    const a = r.nA ? r.sumA / r.nA : null;
    const b = r.nB ? r.sumB / r.nB : null;
    if (agg === "sum") return { group: r.group, before: r.nA ? r.sumA : null, after: r.nB ? r.sumB : null, contribution: r.sumB - r.sumA };
    const wA = NA ? r.nA / NA : 0;
    const wB = NB ? r.nB / NB : 0;
    const base = a ?? b ?? avgA; // a group that is new this period is measured from its own level
    const mix = (wB - wA) * (base - avgA);
    const rate = a !== null && b !== null ? wB * (b - a) : 0;
    return { group: r.group, before: a, after: b, contribution: mix + rate };
  });
  return {
    before: agg === "sum" ? SA : avgA,
    after: agg === "sum" ? SB : NB ? SB / NB : 0,
    parts: parts.sort((x, y) => Math.abs(y.contribution) - Math.abs(x.contribution)),
  };
}

/** Keeps the eight largest parts and folds the rest into "Other". */
function fold(parts: Part[]): Part[] {
  if (parts.length <= 9) return parts;
  const rest = parts.slice(8);
  return [...parts.slice(0, 8), { group: `Other (${rest.length})`, before: null, after: null, contribution: rest.reduce((s, p) => s + p.contribution, 0) }];
}

/** Explains the change into period `index` from the period before it. */
export async function explain(db: Db, p: Profile, drill: Drill, index: number): Promise<Explanation | null> {
  if (index < 1 || index >= drill.periods.length) return null;
  const a = drill.periods[index - 1].slice(0, 10);
  const b = drill.periods[index].slice(0, 10);
  const period = `strftime(date_trunc('${drill.grain}', ${q(drill.time)}), '%Y-%m-%d')`;
  const m = q(drill.measure);
  const cols = categories(p, 60).filter((c) => c.name !== drill.measure && c.name !== drill.time);

  const breakdowns: Breakdown[] = [];
  let totals: { before: number; after: number } | null = null;
  for (const c of cols.slice(0, 6)) {
    const sql = `SELECT coalesce(CAST(${q(c.name)} AS VARCHAR), '(blank)') AS grp,
  sum(${m}) FILTER (WHERE ${period} = '${a}') AS sum_a, count(${m}) FILTER (WHERE ${period} = '${a}') AS n_a,
  sum(${m}) FILTER (WHERE ${period} = '${b}') AS sum_b, count(${m}) FILTER (WHERE ${period} = '${b}') AS n_b
FROM data WHERE ${period} IN ('${a}', '${b}')
GROUP BY 1`;
    const rows = (await db.query(sql)).map((r) => ({ group: String(r.grp), sumA: num(r.sum_a), nA: num(r.n_a), sumB: num(r.sum_b), nB: num(r.n_b) }));
    if (!rows.length) continue;
    const d = decompose(rows, drill.agg);
    totals = { before: d.before, after: d.after };
    const change = d.after - d.before;
    const lead = d.parts.find((x) => Math.sign(x.contribution) === Math.sign(change));
    const score = change && lead ? Math.min(1, lead.contribution / change) * (d.parts.length > 2 ? 1 : 0.6) : 0;
    breakdowns.push({ column: c.name, parts: fold(d.parts), score, sql });
  }

  if (!totals) {
    // No category columns: still report the change itself.
    const sql = `SELECT ${drill.agg}(${m}) FILTER (WHERE ${period} = '${a}') AS a, ${drill.agg}(${m}) FILTER (WHERE ${period} = '${b}') AS b FROM data`;
    const [r] = await db.query(sql);
    totals = { before: num(r.a), after: num(r.b) };
  }

  breakdowns.sort((x, y) => y.score - x.score);
  const change = totals.after - totals.before;
  const what = `${drill.agg === "avg" ? "Average " : ""}${label(drill.measure)}`;
  const from = periodLabel(a, drill.grain);
  const to = periodLabel(b, drill.grain);
  let headline = `${what[0].toUpperCase()}${what.slice(1)} ${change > 0 ? "rose" : change < 0 ? "fell" : "held steady"}${change ? ` by ${fmt(Math.abs(change))}` : ""} from ${from} to ${to}.`;
  const top = breakdowns[0];
  const lead = top?.parts.find((x) => Math.sign(x.contribution) === Math.sign(change));
  if (change && top && lead) {
    const share = Math.round((lead.contribution / change) * 100);
    headline += ` Biggest driver: ${label(top.column)} “${lead.group}”, ${lead.contribution > 0 ? "+" : "−"}${fmt(Math.abs(lead.contribution))}${share > 0 && share <= 100 ? ` (${share}% of the change)` : ""}.`;
  }
  return { from, to, before: totals.before, after: totals.after, change, breakdowns, headline };
}
