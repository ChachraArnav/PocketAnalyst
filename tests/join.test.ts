import { applyFix } from "../src/lib/clean";
import { findKeys, joinSql } from "../src/lib/join";
import { nodeDb } from "./nodeDb";

it("finds the shared key and joins a lookup file without adding rows", async () => {
  const db = await nodeDb("school-supply-orders.csv", "region-targets.csv");
  const keys = await findKeys(db);
  expect(keys[0]).toMatchObject({ left: "region", right: "Region", fanout: 1, rowsAfter: 406 });
  expect(keys[0].matched).toBe(1); // matches even "west" and " West"
  await applyFix(db, { id: "join", column: null, title: "", detail: "", examples: [], fix: await joinSql(db, keys[0], "region-targets.csv") });
  const cols = (await db.query("SELECT column_name AS c FROM information_schema.columns WHERE table_name = 'data'")).map((r) => r.c);
  expect(cols).toEqual(expect.arrayContaining(["region", "Manager", "Yearly target"]));
  expect(cols).not.toContain("Region");
  const [{ n, missing }] = await db.query('SELECT count(*) AS n, count(*) FILTER (WHERE "Manager" IS NULL) AS missing FROM data');
  expect([Number(n), Number(missing)]).toEqual([406, 0]);
});

it("finds no key between unrelated files", async () => {
  const db = await nodeDb("seattle-weather.csv", "region-targets.csv");
  expect(await findKeys(db)).toEqual([]);
});
