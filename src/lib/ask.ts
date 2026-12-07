import { fmt, label } from "./format";
import type { ChartSpec, Column, Row } from "./types";

export interface Plan {
  sql: string;
  chart: "line" | "bar" | "scatter" | "table" | "number";
  x?: string;
  y?: string;
  title: string;
}

type Message = { role: "system" | "user" | "assistant"; content: string };

/** Prompt for turning a question into one DuckDB query over `data`. */
export function sqlMessages(question: string, columns: Column[], examples: Record<string, string[]>, error?: { sql: string; message: string }): Message[] {
  const schema = columns
    .map((c) => `- "${c.name}" ${c.type}${examples[c.name]?.length ? `, e.g. ${examples[c.name].map((v) => JSON.stringify(v)).join(", ")}` : ""}`)
    .join("\n");
  const system = [
    "You write one DuckDB SQL query that answers a question about a table named data.",
    "Use only these columns, double-quoted exactly as written:",
    schema,
    "Rules: one SELECT (WITH is fine). No other tables, files or functions that read files. Give result columns short names.",
    "For a trend, return one row per period, ordered by time, using date_trunc. For a ranking, ORDER BY the value DESC and LIMIT 15.",
    'Reply with JSON only: {"sql": "...", "chart": "line|bar|scatter|table|number", "x": "result column for the x axis or categories", "y": "result column with the numbers", "title": "a short title"}',
  ].join("\n");
  const messages: Message[] = [
    { role: "system", content: system },
    { role: "user", content: question },
  ];
  if (error) {
    messages.push({ role: "assistant", content: JSON.stringify({ sql: error.sql }) });
    messages.push({ role: "user", content: `That query failed: ${error.message.slice(0, 300)}\nFix it and reply with the JSON again.` });
  }
  return messages;
}

/** Pulls the plan out of the model's reply, tolerating code fences and chatter. */
export function parsePlan(text: string): Plan | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const raw = JSON.parse(match[0]) as Partial<Plan>;
    if (typeof raw.sql !== "string" || !raw.sql.trim()) return null;
    const chart = ["line", "bar", "scatter", "table", "number"].includes(raw.chart as string) ? (raw.chart as Plan["chart"]) : "table";
    return { sql: raw.sql, chart, x: raw.x || undefined, y: raw.y || undefined, title: typeof raw.title === "string" ? raw.title : "Answer" };
  } catch {
    return null;
  }
}

const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);

/**
 * Draws the result the way the model suggested when the result supports it,
 * and falls back to a table otherwise. The numbers are always the query's.
 */
export function chartFor(plan: Plan, rows: Row[]): ChartSpec {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const table: ChartSpec = { kind: "table", columns: cols, rows };
  if (rows.length === 0) return table;
  const numeric = cols.filter((c) => rows.every((r) => r[c] === null || isNum(r[c])));
  const y = plan.y && numeric.includes(plan.y) ? plan.y : numeric[numeric.length - 1];
  const x = plan.x && cols.includes(plan.x) && plan.x !== y ? plan.x : cols.find((c) => c !== y);
  if (!y || !x) return table;
  const text = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
  if (plan.chart === "line" && rows.length >= 2) {
    return { kind: "line", x: rows.map((r) => text(r[x])), series: [{ name: label(y), values: rows.map((r) => (r[y] === null ? null : Number(r[y]))) }], yLabel: label(y) };
  }
  if (plan.chart === "bar" && rows.length <= 30) {
    return { kind: "bar", categories: rows.map((r) => text(r[x])), values: rows.map((r) => Number(r[y] ?? 0)), valueLabel: label(y) };
  }
  if (plan.chart === "scatter" && numeric.includes(x)) {
    return { kind: "scatter", points: rows.map((r) => [Number(r[x]), Number(r[y])]), xLabel: label(x), yLabel: label(y) };
  }
  return table;
}

/** Prompt for a short, faithful explanation of a result. */
export function narrationMessages(question: string, rows: Row[]): Message[] {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const lines = rows.slice(0, 20).map((r) => cols.map((c) => (isNum(r[c]) ? fmt(r[c] as number) : String(r[c]))).join(" | "));
  return [
    {
      role: "system",
      content:
        "You explain a query result to someone who asked a question about their data. Two sentences, plain English. Use only numbers that appear in the result. If the result does not answer the question, say so.",
    },
    { role: "user", content: `Question: ${question}\nResult (${rows.length} rows; first 20 shown):\n${cols.join(" | ")}\n${lines.join("\n")}` },
  ];
}
