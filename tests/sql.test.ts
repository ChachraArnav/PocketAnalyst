import { fmt, label } from "../src/lib/format";
import { guardSql } from "../src/lib/sql";

describe("guardSql", () => {
  it("wraps a plain SELECT in a row limit", () => {
    expect(guardSql("SELECT weather, count(*) FROM data GROUP BY 1;")).toEqual({
      ok: true,
      sql: "SELECT * FROM (SELECT weather, count(*) FROM data GROUP BY 1) AS answer LIMIT 500",
    });
  });
  it("accepts WITH and code fences", () => {
    expect(guardSql("```sql\nWITH t AS (SELECT 1) SELECT * FROM t\n```").ok).toBe(true);
  });
  it("refuses writes, multiple statements and file access", () => {
    for (const bad of [
      "DROP TABLE data",
      "SELECT 1; DELETE FROM data",
      "SELECT * FROM read_csv('/etc/passwd')",
      "WITH x AS (SELECT 1) INSERT INTO data VALUES (1)",
      "INSTALL httpfs",
    ]) {
      expect(guardSql(bad).ok).toBe(false);
    }
  });
  it("does not trip on forbidden words inside strings", () => {
    expect(guardSql("SELECT * FROM data WHERE weather = 'drop'").ok).toBe(true);
  });
});

describe("format", () => {
  it("formats numbers for people", () => {
    expect(fmt(1234567)).toBe("1.2M");
    expect(fmt(35361)).toBe("35,361");
    expect(fmt(12.345)).toBe("12.3");
    expect(fmt(0.01234)).toBe("0.0123");
    expect(fmt(null)).toBe("–");
  });
  it("turns column names into words", () => {
    expect(label("temp_max")).toBe("temp max");
    expect(label("netGeneration")).toBe("net Generation");
  });
});
