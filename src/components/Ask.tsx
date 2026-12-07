import { useEffect, useMemo, useState } from "react";
import type { Loaded } from "../App";
import { chartFor, narrationMessages, parsePlan, sqlMessages, type Plan } from "../lib/ask";
import { browserDb } from "../lib/db";
import { Llm, type ModelStatus } from "../lib/engine";
import { label } from "../lib/format";
import { categories, measures } from "../lib/insights";
import { guardSql } from "../lib/sql";
import type { ChartSpec, Row } from "../lib/types";
import { Chart } from "./Chart";
import { ResultTable } from "./ResultTable";

const llm = new Llm();

type Answer =
  | { state: "working"; step: string }
  | { state: "done"; question: string; plan: Plan; sql: string; rows: Row[]; chart: ChartSpec; narration: string }
  | { state: "failed"; message: string; sql?: string };

/** Three questions that fit this file's columns, to show what's possible. */
function suggestions(data: Loaded): string[] {
  const m = measures(data.profile)[0];
  const c = categories(data.profile)[0];
  const t = data.profile.columns.find((x) => x.kind === "time");
  const out: string[] = [];
  if (m && t) out.push(`How did ${label(m.name)} change each year?`);
  if (m && c) out.push(`Which ${label(c.name)} has the highest average ${label(m.name)}?`);
  if (c) out.push(`How many rows are there for each ${label(c.name)}?`);
  if (m) out.push(`What are the 5 highest ${label(m.name)} values?`);
  return out.slice(0, 3);
}

export function Ask({ data }: { data: Loaded }) {
  const [status, setStatus] = useState<ModelStatus>(llm.current);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const ideas = useMemo(() => suggestions(data), [data]);
  useEffect(() => llm.subscribe(setStatus), []);

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text) return;
    setQuestion(text);
    try {
      setAnswer({ state: "working", step: "Writing a query" });
      let error: { sql: string; message: string } | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        const plan = parsePlan(await llm.complete(sqlMessages(text, data.profile.columns, data.examples, error), 400));
        if (!plan) {
          error = { sql: "", message: "The reply was not the JSON asked for." };
          continue;
        }
        const guarded = guardSql(plan.sql);
        if (!guarded.ok) {
          error = { sql: plan.sql, message: guarded.reason };
          continue;
        }
        setAnswer({ state: "working", step: "Running it on your data" });
        let rows: Row[];
        try {
          rows = await browserDb.query(guarded.sql);
        } catch (e) {
          error = { sql: plan.sql, message: e instanceof Error ? e.message : String(e) };
          continue;
        }
        setAnswer({ state: "working", step: "Explaining the result" });
        const narration = rows.length ? (await llm.complete(narrationMessages(text, rows), 160)).trim() : "The query ran but returned no rows.";
        setAnswer({ state: "done", question: text, plan, sql: plan.sql.trim(), rows, chart: chartFor(plan, rows), narration });
        return;
      }
      setAnswer({ state: "failed", message: `Couldn't write a working query for that. ${error?.message ?? ""} Try rephrasing with a column name.`, sql: error?.sql });
    } catch (e) {
      setAnswer({ state: "failed", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const unavailable = status.state === "unsupported" ? status.reason : null;

  return (
    <section className="ask" aria-labelledby="ask-title">
      <h2 id="ask-title">Ask your data</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <label htmlFor="question" className="sr-only">
          Your question
        </label>
        <input
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={ideas[0] ? `e.g. ${ideas[0]}` : "Ask a question about this file"}
          autoComplete="off"
          disabled={!!unavailable}
        />
        <button type="submit" className="primary" disabled={!!unavailable || answer?.state === "working"}>
          Ask
        </button>
      </form>
      {unavailable ? (
        <p className="hint">{unavailable} The charts below still work everywhere.</p>
      ) : (
        <ul className="ideas" aria-label="Example questions">
          {ideas.map((idea) => (
            <li key={idea}>
              <button type="button" onClick={() => void ask(idea)} disabled={answer?.state === "working"}>
                {idea}
              </button>
            </li>
          ))}
        </ul>
      )}

      {status.state === "loading" ? (
        <p className="hint" role="status">
          Downloading the AI model, once: {Math.round(status.fraction * 100)}%. After this it loads from your browser's cache.
        </p>
      ) : null}
      {status.state === "error" ? <p className="error">The AI couldn't start: {status.message}</p> : null}

      {answer?.state === "working" ? (
        <p className="busy" role="status">
          <span className="spinner" aria-hidden="true" />
          {answer.step}…
        </p>
      ) : null}
      {answer?.state === "failed" ? (
        <div className="answer failed" role="alert">
          <p>{answer.message}</p>
          {answer.sql ? (
            <pre>
              <code>{answer.sql}</code>
            </pre>
          ) : null}
        </div>
      ) : null}
      {answer?.state === "done" ? (
        <article className="answer">
          <h3>{answer.plan.title || answer.question}</h3>
          <p className="narration">
            {answer.narration}
            <span className="ai-note">Written by the AI from the result below.</span>
          </p>
          {answer.chart.kind === "table" ? (
            <ResultTable rows={answer.rows.slice(0, 50)} columns={answer.chart.columns} />
          ) : (
            <Chart spec={answer.chart} label={answer.plan.title} />
          )}
          <details className="sql" open>
            <summary>The SQL it ran</summary>
            <pre>
              <code>{answer.sql}</code>
            </pre>
          </details>
        </article>
      ) : null}
    </section>
  );
}
