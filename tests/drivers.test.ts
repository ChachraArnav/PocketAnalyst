import { decompose, explain } from "../src/lib/drivers";
import { buildInsights } from "../src/lib/insights";
import { profile } from "../src/lib/profile";
import { nodeDb } from "./nodeDb";

describe("decompose", () => {
  it("splits a sum change exactly", () => {
    const d = decompose(
      [
        { group: "a", sumA: 10, nA: 1, sumB: 30, nB: 1 },
        { group: "b", sumA: 20, nA: 1, sumB: 15, nB: 1 },
      ],
      "sum",
    );
    expect(d.after - d.before).toBe(15);
    expect(d.parts.reduce((s, p) => s + p.contribution, 0)).toBe(15);
    expect(d.parts[0].group).toBe("a");
  });

  it("splits an average change into parts that add up, including mix shifts", () => {
    const rows = [
      { group: "sun", sumA: 100, nA: 10, sumB: 300, nB: 20 },
      { group: "rain", sumA: 200, nA: 20, sumB: 100, nB: 10 },
    ];
    const d = decompose(rows, "avg");
    expect(d.before).toBeCloseTo(10);
    expect(d.after).toBeCloseTo(400 / 30);
    const sum = d.parts.reduce((s, p) => s + p.contribution, 0);
    expect(sum).toBeCloseTo(d.after - d.before, 10);
  });
});

describe("explain on real data", () => {
  it("explains a month of Seattle weather with parts that add up", async () => {
    const db = await nodeDb("seattle-weather.csv");
    const p = await profile(db);
    const trend = (await buildInsights(db, p)).find((i) => i.id === "trend")!;
    expect(trend.drill).toBeDefined();
    const e = (await explain(db, p, trend.drill!, 6))!;
    expect(e.from).toBe("Jun 2012");
    expect(e.to).toBe("Jul 2012");
    expect(e.breakdowns[0].column).toBe("weather");
    const sum = e.breakdowns[0].parts.reduce((s, x) => s + x.contribution, 0);
    expect(sum).toBeCloseTo(e.change, 8);
    expect(e.headline).toMatch(/^Average temp (max|min) (rose|fell) by/);
    expect(await explain(db, p, trend.drill!, 0)).toBeNull();
  });

  it("explains panel data by its own series", async () => {
    const db = await nodeDb("iowa-electricity.csv");
    const p = await profile(db);
    const trend = (await buildInsights(db, p)).find((i) => i.id === "trend")!;
    const e = (await explain(db, p, trend.drill!, 5))!;
    const sum = e.breakdowns[0].parts.reduce((s, x) => s + x.contribution, 0);
    expect(sum).toBeCloseTo(e.change, 6);
  });
});
