import { buildInsights } from "../src/lib/insights";
import { classify, profile } from "../src/lib/profile";
import { nodeDb } from "./nodeDb";

describe("classify", () => {
  it("reads kinds from type, cardinality and name", () => {
    expect(classify("DATE", 100, 100, "date")).toBe("time");
    expect(classify("DOUBLE", 500, 1000, "temp_max")).toBe("number");
    expect(classify("BIGINT", 1000, 1000, "order_id")).toBe("text");
    expect(classify("VARCHAR", 5, 1000, "weather")).toBe("category");
    expect(classify("VARCHAR", 990, 1000, "comment")).toBe("text");
  });
});

describe("insights on real data", () => {
  it("profiles Seattle weather", async () => {
    const db = await nodeDb("seattle-weather.csv");
    const p = await profile(db);
    expect(p.rows).toBe(1461);
    const kinds = Object.fromEntries(p.columns.map((c) => [c.name, c.kind]));
    expect(kinds).toMatchObject({ date: "time", temp_max: "number", weather: "category" });
  });

  it("finds a monthly trend, a breakdown, a distribution and a relationship", async () => {
    const db = await nodeDb("seattle-weather.csv");
    const insights = await buildInsights(db, await profile(db));
    const ids = insights.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["trend", "breakdown", "distribution", "relationship", "correlations"]));
    const trend = insights.find((i) => i.id === "trend")!;
    expect(trend.chart.kind).toBe("line");
    if (trend.chart.kind === "line") expect(trend.chart.x).toHaveLength(48);
    expect(trend.title).toMatch(/^Average temp (max|min)/);
    const rel = insights.find((i) => i.id === "relationship")!;
    expect(rel.title).toMatch(/Temp (max|min) and temp (max|min) rise and fall together/i);
    const breakdown = insights.find((i) => i.id === "breakdown")!;
    if (breakdown.chart.kind === "bar") expect(breakdown.chart.categories.length).toBeGreaterThan(2);
  });

  it("draws one line per source for panel data", async () => {
    const db = await nodeDb("iowa-electricity.csv");
    const insights = await buildInsights(db, await profile(db));
    const trend = insights.find((i) => i.id === "trend")!;
    expect(trend.chart.kind).toBe("line");
    if (trend.chart.kind === "line") expect(trend.chart.series.map((s) => s.name).sort()).toEqual(["Fossil Fuels", "Nuclear Energy", "Renewables"]);
    expect(trend.title).toMatch(/^Renewables grew the most/);
  });

  it("handles a wide monthly table", async () => {
    const db = await nodeDb("us-employment.csv");
    const insights = await buildInsights(db, await profile(db));
    expect(insights.find((i) => i.id === "trend")?.chart.kind).toBe("line");
    expect(insights.find((i) => i.id === "correlations")).toBeTruthy();
  });
});
