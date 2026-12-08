import { useEffect, useState } from "react";
import { explain, type Explanation } from "../lib/drivers";
import { browserDb } from "../lib/db";
import { fmt, label } from "../lib/format";
import type { Drill, Profile } from "../lib/types";

/** Explains the change into a picked period: a sentence, then exact parts per group as diverging bars. */
export function Why({ drill, profile, labels, picked, onPick }: { drill: Drill; profile: Profile; labels: string[]; picked: number | null; onPick: (i: number) => void }) {
  const [state, setState] = useState<{ at: number; result: Explanation | null; error?: string } | null>(null);
  const [col, setCol] = useState(0);

  useEffect(() => {
    if (picked === null || picked < 1) return;
    let live = true;
    explain(browserDb, profile, drill, picked)
      .then((result) => {
        if (!live) return;
        setState({ at: picked, result });
        setCol(0);
      })
      .catch((e: unknown) => {
        if (live) setState({ at: picked, result: null, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      live = false;
    };
  }, [picked, drill, profile]);

  const result = state && state.at === picked ? state.result : null;
  const loading = picked !== null && picked > 0 && (!state || state.at !== picked);
  const b = result?.breakdowns[col];
  const max = b ? Math.max(...b.parts.map((p) => Math.abs(p.contribution)), 1e-9) : 1;

  return (
    <div className="why">
      <div className="why-head">
        <label htmlFor={`why-${drill.measure}`}>Why did it change?</label>
        <select id={`why-${drill.measure}`} value={picked ?? ""} onChange={(e) => onPick(Number(e.target.value))}>
          <option value="" disabled>
            Click the chart or pick a {drill.grain}
          </option>
          {labels.map((l, i) =>
            i ? (
              <option key={l + i} value={i}>
                {labels[i - 1]} → {l}
              </option>
            ) : null,
          )}
        </select>
      </div>

      {loading ? <p className="why-wait">Breaking it down…</p> : null}
      {state?.error ? <p className="why-wait">That breakdown failed: {state.error}</p> : null}

      {result ? (
        <div className="why-body" aria-live="polite">
          <p className="why-line">{result.headline}</p>
          {result.breakdowns.length > 1 ? (
            <div className="why-tabs" role="group" aria-label="Break down by">
              {result.breakdowns.map((x, i) => (
                <button key={x.column} type="button" aria-pressed={i === col} onClick={() => setCol(i)}>
                  By {label(x.column)}
                </button>
              ))}
            </div>
          ) : null}
          {b ? (
            <>
              <ul className="parts">
                {b.parts.map((p) => (
                  <li key={p.group}>
                    <span className="g" title={p.group}>
                      {p.group}
                    </span>
                    <span className="track">
                      <span className={`fill ${p.contribution < 0 ? "neg" : "pos"}`} style={{ width: `${(Math.abs(p.contribution) / max) * 50}%` }} />
                    </span>
                    <span className="v">
                      {p.contribution >= 0 ? "+" : "−"}
                      {fmt(Math.abs(p.contribution))}
                    </span>
                    <span className="ba">{p.before !== null || p.after !== null ? `${fmt(p.before)} → ${fmt(p.after)}` : ""}</span>
                  </li>
                ))}
              </ul>
              <p className="why-note">
                {drill.agg === "avg"
                  ? "Each bar is that group's part of the change in the average: its own values moving, plus it making up more or fewer of the rows. The bars add up to the total change."
                  : "Each bar is that group's own change. The bars add up to the total change."}
              </p>
              <details className="sql">
                <summary>Show the SQL for this breakdown</summary>
                <pre>
                  <code>{b.sql}</code>
                </pre>
              </details>
            </>
          ) : (
            <p className="why-note">There's no category column in this file to break the change down by.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
