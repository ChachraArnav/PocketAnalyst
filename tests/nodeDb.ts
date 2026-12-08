import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { Db, Row } from "../src/lib/types";
import { toRows } from "../src/lib/rows";

const require = createRequire(import.meta.url);

/** DuckDB-WASM's blocking Node build, so tests run the same SQL the browser runs. */
export async function nodeDb(csv: string, extra?: string): Promise<Db> {
  const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs");
  const dist = path.dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs"));
  const db = await duckdb.createDuckDB(
    {
      mvp: { mainModule: path.join(dist, "duckdb-mvp.wasm"), mainWorker: path.join(dist, "duckdb-node-mvp.worker.cjs") },
      eh: { mainModule: path.join(dist, "duckdb-eh.wasm"), mainWorker: path.join(dist, "duckdb-node-eh.worker.cjs") },
    },
    new duckdb.VoidLogger(),
    duckdb.NODE_RUNTIME,
  );
  await db.instantiate(() => {});
  const conn = db.connect();
  db.registerFileBuffer("input.csv", new Uint8Array(readFileSync(path.join("public/samples", csv))));
  conn.query("CREATE TABLE data AS SELECT * FROM read_csv_auto('input.csv')");
  if (extra) {
    db.registerFileBuffer("extra.csv", new Uint8Array(readFileSync(path.join("public/samples", extra))));
    conn.query("CREATE TABLE extra AS SELECT * FROM read_csv_auto('extra.csv')");
  }
  return { query: async (sql: string): Promise<Row[]> => toRows(conn.query(sql)) };
}
