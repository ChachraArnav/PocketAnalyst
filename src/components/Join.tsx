import { useEffect, useState } from "react";
import { applyFix } from "../lib/clean";
import { browserDb } from "../lib/db";
import { describe, findKeys, joinSql, type JoinKey } from "../lib/join";

/** After a second file is loaded into `extra`: suggests how to join it and does the join. */
export function Join({ fileName, rows, onDone, onCancel }: { fileName: string; rows: number; onDone: () => Promise<void>; onCancel: () => void }) {
  const [keys, setKeys] = useState<JoinKey[] | null>(null);
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    findKeys(browserDb)
      .then((k) => {
        if (live) setKeys(k);
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      live = false;
    };
  }, []);

  const join = async () => {
    if (!keys?.[pick]) return;
    setBusy(true);
    setError(null);
    try {
      const sql = await joinSql(browserDb, keys[pick], fileName);
      await applyFix(browserDb, { id: "join", column: null, title: `Joined ${fileName}`, detail: "", examples: [], fix: sql });
      await onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const key = keys?.[pick];
  return (
    <section className="join" aria-labelledby="join-title">
      <h2 id="join-title">Add {fileName} to this table</h2>
      {!keys && !error ? <p className="join-sub">Looking for columns the two files share…</p> : null}
      {keys && !keys.length ? <p className="join-sub">These files don't share a column with matching values, so there's nothing to join them on.</p> : null}
      {keys && keys.length ? (
        <>
          <div className="join-row">
            <label htmlFor="join-key">Match rows on</label>
            <select id="join-key" value={pick} onChange={(e) => setPick(Number(e.target.value))}>
              {keys.map((k, i) => (
                <option key={`${k.left}|${k.right}`} value={i}>
                  {k.left} = {k.right} ({Math.round(k.matched * 100)}% match)
                </option>
              ))}
            </select>
          </div>
          {key ? <p className="join-sub">{describe(key, rows)} Rows without a match are kept, with the new columns left blank. Capitals and extra spaces are ignored when matching.</p> : null}
        </>
      ) : null}
      {error ? <p className="health-error">The join didn't work: {error}</p> : null}
      <div className="join-actions">
        {keys && keys.length ? (
          <button type="button" className="primary small" disabled={busy} onClick={() => void join()}>
            {busy ? "Joining…" : "Join the files"}
          </button>
        ) : null}
        <button type="button" className="ghost small" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
