import * as echarts from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { optionsFor } from "../components/Chart";
import { fmt, label } from "./format";
import type { Db, Insight, Profile, Row } from "./types";

echarts.use([SVGRenderer]);

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A chart as an SVG string, drawn without a page. */
export function chartSvg(insight: Insight, width = 880, height = 340): string {
  if (insight.chart.kind === "table") return "";
  const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width, height });
  chart.setOption(optionsFor(insight.chart, false));
  const svg = chart.renderToSVGString();
  chart.dispose();
  return svg;
}

function table(columns: string[], rows: Row[]): string {
  const cell = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "number" ? fmt(v) : v);
  return `<div class="scroll"><table><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${columns.map((c) => `<td>${esc(cell(r[c]))}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div>`;
}

function csvValue(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The table as CSV, for embedding when it's small enough. */
export async function tableCsv(db: Db, columns: string[], maxRows = 50000): Promise<string | null> {
  const [{ n }] = await db.query("SELECT count(*) AS n FROM data");
  if (Number(n) > maxRows) return null;
  const rows = await db.query("SELECT * FROM data");
  return [columns.map(csvValue).join(","), ...rows.map((r) => columns.map((c) => csvValue(r[c])).join(","))].join("\n");
}

/**
 * One self-contained HTML file: the findings, each chart as SVG, the SQL
 * behind it, and (for files up to 50,000 rows) the data itself as a CSV link.
 * It opens anywhere, with no account, server or internet connection.
 */
export function reportHtml(opts: { name: string; profile: Profile; insights: Insight[]; preview: Row[]; csv: string | null; when: Date }): string {
  const { name, profile: p, insights, preview, csv, when } = opts;
  const title = label(name.replace(/\.[a-z]+$/i, ""));
  const cols = p.columns.map((c) => c.name);
  const date = when.toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });
  const cards = insights
    .map(
      (i) => `<section class="card"><h2>${esc(i.title)}</h2><p class="note">${esc(i.note)}</p>${
        i.chart.kind === "table" ? table(i.chart.columns, i.chart.rows) : `<div class="fig">${chartSvg(i)}</div>`
      }<details><summary>The SQL behind this</summary><pre><code>${esc(i.sql)}</code></pre></details></section>`,
    )
    .join("");
  const dataLink = csv
    ? `<p><a class="dl" download="${esc(name.replace(/\.[a-z]+$/i, ""))}.csv" href="data:text/csv;charset=utf-8,${encodeURIComponent(csv)}">Download the data (CSV, ${fmt(p.rows)} rows)</a></p>`
    : `<p class="note">The data has more than 50,000 rows, so it isn't included in this file.</p>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Pocket Analyst report</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box;min-width:0}
body{margin:0;background:#071110;color:#e8f1ef;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:40px 20px 64px}
h1{font-size:clamp(30px,5vw,44px);line-height:1.05;text-transform:capitalize;margin:6px 0 8px;letter-spacing:-.02em}
.by{color:#9db2ae;margin:0}
dl{display:flex;flex-wrap:wrap;gap:12px 32px;margin:24px 0 32px}dt{color:#9db2ae;font-size:13px}dd{margin:0;font-size:22px;font-weight:650}
.card{background:#0c1615;border:1px solid #1d2b29;border-radius:14px;padding:20px;margin:0 0 18px}
.card h2{font-size:20px;margin:0 0 4px}.note{color:#9db2ae;margin:0 0 12px}
.fig svg{width:100%;height:auto;display:block}
details{margin-top:10px;color:#9db2ae}pre{background:#12201e;padding:12px;border-radius:10px;overflow-x:auto;color:#e8f1ef;font-size:13px}
.scroll{overflow-x:auto}table{border-collapse:collapse;font-size:14px;width:100%}th,td{text-align:left;padding:6px 10px;border-bottom:1px solid #1d2b29;white-space:nowrap}th{color:#9db2ae;font-weight:600}
a{color:#3fd6b8}.dl{display:inline-block;margin-top:8px;font-weight:650}
footer{color:#6f8783;font-size:14px;margin-top:32px}
@media print{body{background:#fff;color:#111}.card{border-color:#ccc;background:#fff}.note,dt,details{color:#555}}
</style></head><body><main>
<p class="by">Pocket Analyst report · ${esc(date)}</p>
<h1>${esc(title)}</h1>
<dl><div><dt>Rows</dt><dd>${fmt(p.rows)}</dd></div><div><dt>Columns</dt><dd>${p.columns.length}</dd></div></dl>
${cards}
<section class="card"><h2>The data</h2><p class="note">First ${preview.length} rows.</p>${table(cols, preview)}${dataLink}</section>
<footer>Made in the browser with Pocket Analyst. The file never left the computer it was analysed on.</footer>
</main></body></html>`;
}

/** Saves the report through the browser's download. */
export function download(html: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
