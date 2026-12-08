import { applyFix, findIssues, undoFix } from "../src/lib/clean";
import { buildInsights } from "../src/lib/insights";
import { profile } from "../src/lib/profile";
import { nodeDb } from "./nodeDb";

describe("fix my data", () => {
  it("finds nothing to fix in a clean file", async () => {
    const db = await nodeDb("seattle-weather.csv");
    expect(await findIssues(db)).toEqual([]);
  });

  it("finds and fixes the usual mess, with undo", async () => {
    const db = await nodeDb("school-supply-orders.csv");
    const issues = await findIssues(db);
    const ids = issues.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["duplicates", "number:amount", "variants:region", "blank:channel"]));
    expect(issues.find((i) => i.id === "duplicates")!.title).toBe("6 duplicate rows");

    const count = async () => Number((await db.query("SELECT count(*) AS n FROM data"))[0].n);
    await applyFix(db, issues.find((i) => i.id === "duplicates")!);
    expect(await count()).toBe(400);
    await undoFix(db);
    expect(await count()).toBe(406);

    await applyFix(db, await findIssues(db));
    expect(await findIssues(db)).toEqual([]);
    await undoFix(db);
    expect((await findIssues(db)).length).toBe(issues.length);
    await applyFix(db, issues);
    const regions = (await db.query("SELECT DISTINCT region AS r FROM data ORDER BY 1")).map((r) => r.r);
    expect(regions).toEqual(["East", "North", "South", "West"]);
    const [{ total }] = await db.query("SELECT sum(amount) AS total FROM data");
    expect(Number(total)).toBeGreaterThan(1000);

    // Once fixed, the file gets a trend and a breakdown.
    const insights = await buildInsights(db, await profile(db));
    expect(insights.map((i) => i.id)).toEqual(expect.arrayContaining(["trend", "breakdown"]));
  });
});
