import { reportHtml, tableCsv } from "../src/lib/exportReport";
import { buildInsights } from "../src/lib/insights";
import { preview, profile } from "../src/lib/profile";
import { nodeDb } from "./nodeDb";

it("builds a self-contained report with SVG charts, SQL and the data", async () => {
  const db = await nodeDb("seattle-weather.csv");
  const p = await profile(db);
  const insights = await buildInsights(db, p);
  const csv = await tableCsv(db, p.columns.map((c) => c.name));
  expect(csv!.split("\n")).toHaveLength(1462);
  const html = reportHtml({ name: "seattle-weather.csv", profile: p, insights, preview: await preview(db), csv, when: new Date(2026, 11, 8) });
  expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
  expect((html.match(/<svg/g) ?? []).length).toBe(insights.filter((i) => i.chart.kind !== "table").length);
  expect(html).toContain("<h1>seattle weather</h1>");
  expect(html).toContain("data:text/csv");
  expect(html).not.toMatch(/<script/i);
  expect(html).not.toMatch(/src="http/);
});
