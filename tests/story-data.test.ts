// The front page's Seattle story is precomputed from the real pipeline, so it
// never touches the table a visitor's own file goes into. This test fails if
// the committed data drifts from what the pipeline produces now.
// Regenerate with: WRITE_STORY=1 npx vitest run tests/story-data.test.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { EXAMPLE_SQL } from "../src/components/story/example";
import { buildInsights } from "../src/lib/insights";
import { preview, profile } from "../src/lib/profile";
import { nodeDb } from "./nodeDb";

const FILE = "src/components/story/sample.json";
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(x) ? x.slice(0, 10) : x)));

it("story data matches the pipeline", async () => {
  const db = await nodeDb("seattle-weather.csv");
  const p = await profile(db);
  const [insights, rows, example] = await Promise.all([buildInsights(db, p), preview(db, 8), db.query(EXAMPLE_SQL)]);
  const data = plain({ profile: p, insights, rows, example: { sql: EXAMPLE_SQL, rows: example } });
  if (process.env.WRITE_STORY || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(data));
  expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(data);
});
