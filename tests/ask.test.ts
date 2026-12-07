import { chartFor, narrationMessages, parsePlan, sqlMessages } from "../src/lib/ask";
import type { Column } from "../src/lib/types";

const cols: Column[] = [
  { name: "date", type: "DATE", kind: "time", distinct: 10, nullPct: 0, min: null, max: null },
  { name: "temp_max", type: "DOUBLE", kind: "number", distinct: 10, nullPct: 0, min: null, max: null },
];

describe("sqlMessages", () => {
  it("lists the real columns with examples and asks for JSON", () => {
    const [system, user] = sqlMessages("Which month was hottest?", cols, { temp_max: ["12.8"] });
    expect(system.content).toContain('"temp_max" DOUBLE, e.g. "12.8"');
    expect(system.content).toContain("Reply with JSON only");
    expect(user.content).toBe("Which month was hottest?");
  });
  it("feeds a failed query back once", () => {
    const m = sqlMessages("q", cols, {}, { sql: "SELECT nope", message: "Binder Error: column nope" });
    expect(m).toHaveLength(4);
    expect(m[3].content).toContain("Binder Error");
  });
});

describe("parsePlan", () => {
  it("reads JSON wrapped in chatter or fences", () => {
    const plan = parsePlan('Sure!\n```json\n{"sql": "SELECT 1 AS x", "chart": "bar", "x": "a", "y": "x", "title": "T"}\n```');
    expect(plan).toEqual({ sql: "SELECT 1 AS x", chart: "bar", x: "a", y: "x", title: "T" });
  });
  it("falls back to a table for an unknown chart and rejects empty SQL", () => {
    expect(parsePlan('{"sql": "SELECT 1", "chart": "pie"}')?.chart).toBe("table");
    expect(parsePlan('{"sql": ""}')).toBeNull();
    expect(parsePlan("no json here")).toBeNull();
  });
});

describe("chartFor", () => {
  const rows = [
    { month: new Date("2015-01-01"), avg_temp: 9.5 },
    { month: new Date("2015-02-01"), avg_temp: 11.2 },
    { month: new Date("2015-03-01"), avg_temp: 14.1 },
  ];
  it("draws a line when the result has a time axis and numbers", () => {
    const c = chartFor({ sql: "", chart: "line", x: "month", y: "avg_temp", title: "" }, rows);
    expect(c.kind).toBe("line");
    if (c.kind === "line") expect(c.x[0]).toBe("2015-01-01");
  });
  it("uses the result's numeric column when the model named the wrong one", () => {
    const c = chartFor({ sql: "", chart: "bar", x: "month", y: "nope", title: "" }, rows);
    expect(c.kind === "bar" && c.values).toEqual([9.5, 11.2, 14.1]);
  });
  it("falls back to a table when nothing is numeric", () => {
    expect(chartFor({ sql: "", chart: "bar", title: "" }, [{ a: "x" }]).kind).toBe("table");
  });
});

describe("narrationMessages", () => {
  it("shows the model only the result's numbers", () => {
    const [, user] = narrationMessages("Hottest month?", [{ m: "Aug", t: 28.3 }]);
    expect(user.content).toContain("Aug | 28.3");
  });
});
