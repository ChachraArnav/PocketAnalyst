import * as duckdb from "@duckdb/duckdb-wasm";
import ehWorker from "@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url";
import mvpWorker from "@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url";
import ehWasm from "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url";
import mvpWasm from "@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url";
import { toRows } from "./rows";
import type { Db } from "./types";

let ready: Promise<{ db: duckdb.AsyncDuckDB; conn: duckdb.AsyncDuckDBConnection }> | null = null;

/** One DuckDB per tab, in a worker; the first call downloads it (about 7 MB, then cached). */
function start() {
  ready ??= (async () => {
    const bundle = await duckdb.selectBundle({
      mvp: { mainModule: mvpWasm, mainWorker: mvpWorker },
      eh: { mainModule: ehWasm, mainWorker: ehWorker },
    });
    const worker = new Worker(bundle.mainWorker!);
    const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    const conn = await db.connect();
    return { db, conn };
  })();
  return ready;
}

export const browserDb: Db = {
  async query(sql) {
    const { conn } = await start();
    return toRows(await conn.query(sql));
  },
};

const READERS: Record<string, (f: string) => string> = {
  csv: (f) => `read_csv_auto('${f}', sample_size = -1)`,
  tsv: (f) => `read_csv_auto('${f}', delim = '\t', sample_size = -1)`,
  txt: (f) => `read_csv_auto('${f}', sample_size = -1)`,
  json: (f) => `read_json_auto('${f}')`,
  parquet: (f) => `read_parquet('${f}')`,
  xlsx: (f) => `read_xlsx('${f}')`,
};

export const ACCEPTED = Object.keys(READERS).map((x) => `.${x}`).join(",");

/**
 * Loads a file into the table `data`. Nothing is uploaded: the bytes go from
 * the file picker straight into DuckDB in this tab. Excel files need DuckDB's
 * excel extension, which DuckDB fetches the first time.
 */
export async function loadFile(name: string, bytes: Uint8Array, table = "data"): Promise<void> {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const reader = READERS[ext];
  if (!reader) throw new Error(`Pocket Analyst reads ${ACCEPTED.replace(/,/g, ", ")} files. This one is .${ext}.`);
  const { db, conn } = await start();
  const safe = `${table}-input.${ext}`;
  await db.dropFile(safe).catch(() => undefined);
  await db.registerFileBuffer(safe, bytes);
  if (ext === "xlsx") await conn.query("INSTALL excel; LOAD excel;");
  await conn.query(`CREATE OR REPLACE TABLE ${table} AS SELECT * FROM ${reader(safe)}`);
}
