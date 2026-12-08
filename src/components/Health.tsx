import { useState } from "react";
import { applyFix, canUndo, undoFix, type Issue } from "../lib/clean";
import { browserDb } from "../lib/db";

/** Problems found in the file, each fixed in one click with its SQL shown, and undo. */
export function Health({ issues, onChanged }: { issues: Issue[]; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);

  const run = async (key: string, title: string, action: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
      await onChanged();
      setDone(title);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const fixAll = () =>
    run("all", `Fixed ${issues.length} ${issues.length === 1 ? "problem" : "problems"}.`, () => applyFix(browserDb, issues));

  return (
    <section className={`health ${issues.length ? "has" : "clean"}`} aria-labelledby="health-title">
      <div className="health-head">
        <h2 id="health-title">{issues.length ? `${issues.length} ${issues.length === 1 ? "thing" : "things"} to fix in this file` : "No problems found in this file"}</h2>
        <div className="health-actions">
          {done ? (
            <span className="health-done" role="status">
              {done}
            </span>
          ) : null}
          {canUndo() ? (
            <button type="button" className="ghost small" disabled={!!busy} onClick={() => void run("undo", "Undone.", () => undoFix(browserDb))}>
              Undo
            </button>
          ) : null}
          {issues.length > 1 ? (
            <button type="button" className="primary small" disabled={!!busy} onClick={() => void fixAll()}>
              {busy === "all" ? "Fixing…" : "Fix all"}
            </button>
          ) : null}
          {issues.length ? (
            <button type="button" className="ghost small" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? "Hide" : "Show"}
            </button>
          ) : null}
        </div>
      </div>
      {!issues.length ? <p className="health-sub">No duplicate rows, stray spaces, spelling variants, blank cells, or numbers and dates stored as text.</p> : null}
      {error ? <p className="health-error">That fix didn't apply: {error}</p> : null}
      {issues.length && open ? (
        <ul className="issues">
          {issues.map((i) => (
            <li key={i.id}>
              <div className="issue-text">
                <strong>{i.title}</strong>
                <p>{i.detail}</p>
                {i.examples.length ? (
                  <p className="issue-ex">
                    For example: <span>{i.examples.join("   ·   ")}</span>
                  </p>
                ) : null}
                <details className="sql">
                  <summary>Show the SQL</summary>
                  <pre>
                    <code>{i.fix}</code>
                  </pre>
                </details>
              </div>
              <button type="button" className="ghost small" disabled={!!busy} onClick={() => void run(i.id, `Fixed: ${i.title}.`, () => applyFix(browserDb, i))}>
                {busy === i.id ? "Fixing…" : "Fix it"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
