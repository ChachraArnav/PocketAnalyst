import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Loaded } from "../App";
import { fmt, label, pct } from "../lib/format";
import type { Insight } from "../lib/types";
import { Ask } from "./Ask";
import { Chart } from "./Chart";
import { ResultTable } from "./ResultTable";
import { Why } from "./Why";
import { PrivacyMeter } from "./PrivacyMeter";
import { Health } from "./Health";
import { Join } from "./Join";
import { ACCEPTED, browserDb, loadFile } from "../lib/db";
import { download, reportHtml, tableCsv } from "../lib/exportReport";
import type { Profile } from "../lib/types";

function Sql({ sql }: { sql: string }) {
  return (
    <details className="sql">
      <summary>Show the SQL</summary>
      <pre>
        <code>{sql}</code>
      </pre>
    </details>
  );
}

/** Counts up to `value` once, on mount; shows it straight away with reduced motion. */
function CountUp({ value }: { value: number }) {
  const [reduce] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [v, setV] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 1100);
      setV(value * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <>{fmt(Math.round(reduce ? value : v))}</>;
}

function Card({ insight, i, profile }: { insight: Insight; i: number; profile: Profile }) {
  const [picked, setPicked] = useState<number | null>(null);
  const wide = insight.id === "trend";
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) {
        el.classList.add("seen");
        io.disconnect();
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <article ref={ref} className={`card ${wide ? "wide" : ""}`} style={{ "--i": i } as CSSProperties}>
      <h3>{insight.title}</h3>
      <p className="note">{insight.note}</p>
      {insight.chart.kind === "table" ? (
        <ResultTable rows={insight.chart.rows} columns={insight.chart.columns} />
      ) : (
        <Chart
          spec={insight.chart}
          height={wide ? 360 : 300}
          label={`${insight.title} ${insight.note}`}
          onPick={insight.drill ? (k) => k > 0 && setPicked(k) : undefined}
          picked={picked}
        />
      )}
      {insight.drill && insight.chart.kind === "line" ? (
        <Why drill={insight.drill} profile={profile} labels={insight.chart.x} picked={picked} onPick={setPicked} />
      ) : null}
      <Sql sql={insight.sql} />
    </article>
  );
}

const KIND_LABEL = { number: "Number", time: "Date", category: "Category", text: "Text" } as const;

export function Report({ data, onReset, onChanged }: { data: Loaded; onReset: () => void; onChanged: () => Promise<void> }) {
  const { profile: p } = data;
  const [tab, setTab] = useState<"insights" | "data">("insights");
  const [adding, setAdding] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const addFile = async (f: File | undefined) => {
    if (!f) return;
    setNote(null);
    try {
      await loadFile(f.name, new Uint8Array(await f.arrayBuffer()), "extra");
      setAdding(f.name);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    }
  };

  const exportReport = async () => {
    const csv = await tableCsv(browserDb, p.columns.map((c) => c.name));
    const html = reportHtml({ name: data.name, profile: p, insights: data.insights, preview: data.preview, csv, when: new Date() });
    download(html, `${data.name.replace(/\.[a-z]+$/i, "")} report.html`);
  };
  const time = p.columns.find((c) => c.kind === "time");
  const missing = useMemo(() => p.columns.reduce((s, c) => s + c.nullPct, 0) / Math.max(1, p.columns.length), [p.columns]);

  return (
    <div className="report">
      <header className="bar">
        <span className="brand">
          <span className="logo" aria-hidden="true" />
          Pocket Analyst
        </span>
        <span className="file" title={data.name}>
          {data.name}
        </span>
        <PrivacyMeter />
        <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
          Add a file
        </button>
        <input ref={fileRef} type="file" accept={ACCEPTED} hidden onChange={(e) => void addFile(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
        <button type="button" className="ghost" onClick={() => void exportReport()}>
          Save report
        </button>
        <button type="button" className="ghost" onClick={onReset}>
          Open another file
        </button>
      </header>

      <main className="report-main">
        <section className="intro" aria-labelledby="report-title">
          <h1 id="report-title">{label(data.name.replace(/\.[a-z]+$/i, ""))}</h1>
          <dl className="stats">
            <div>
              <dt>Rows</dt>
              <dd>
                <CountUp value={p.rows} />
              </dd>
            </div>
            <div>
              <dt>Columns</dt>
              <dd>{p.columns.length}</dd>
            </div>
            {time ? (
              <div>
                <dt>Covers</dt>
                <dd className="small">
                  {time.min?.slice(0, 10)} to {time.max?.slice(0, 10)}
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Missing values</dt>
              <dd>{pct(missing)}</dd>
            </div>
          </dl>
        </section>

        {note ? <p className="health-error">{note}</p> : null}
        {adding ? (
          <Join
            fileName={adding}
            rows={p.rows}
            onCancel={() => setAdding(null)}
            onDone={async () => {
              await onChanged();
              setAdding(null);
            }}
          />
        ) : null}

        <Health issues={data.issues} onChanged={onChanged} />

        <Ask data={data} />

        <nav className="tabs" aria-label="Report views">
          <button type="button" aria-pressed={tab === "insights"} onClick={() => setTab("insights")}>
            What stands out
          </button>
          <button type="button" aria-pressed={tab === "data"} onClick={() => setTab("data")}>
            The data
          </button>
        </nav>

        {tab === "insights" ? (
          <section className="cards" aria-label="Findings">
            {data.insights.length ? (
              data.insights.map((ins, i) => <Card key={ins.id} insight={ins} i={i} profile={p} />)
            ) : (
              <p className="empty">No charts fit this file automatically. Ask a question above instead.</p>
            )}
          </section>
        ) : (
          <section aria-label="Columns and first rows" className="data-view">
            <ul className="columns">
              {p.columns.map((c) => (
                <li key={c.name}>
                  <strong>{c.name}</strong>
                  <span className={`kind k-${c.kind}`}>{KIND_LABEL[c.kind]}</span>
                  <span className="meta">
                    {fmt(c.distinct)} distinct{c.nullPct > 0 ? `, ${pct(c.nullPct)} missing` : ""}
                  </span>
                </li>
              ))}
            </ul>
            <h2 className="sub">First {data.preview.length} rows</h2>
            <ResultTable rows={data.preview} columns={p.columns.map((c) => c.name)} />
          </section>
        )}
      </main>
    </div>
  );
}
