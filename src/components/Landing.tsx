import { useRef, useState, type DragEvent } from "react";
import { ACCEPTED } from "../lib/db";
import { fmt, label } from "../lib/format";
import { Chart } from "./Chart";
import { HeroCanvas } from "./story/HeroCanvas";
import { Frame, Line, Scene } from "./story/Scene";
import { Typed } from "./story/Typed";
import { EXAMPLE_QUESTION, useSample } from "./story/useSample";

const SAMPLES = [
  { file: "seattle-weather.csv", title: "Seattle weather", detail: "Daily, 2012 to 2015. NOAA." },
  { file: "school-supply-orders.csv", title: "Messy orders", detail: "Made-up sales with typical mistakes to fix." },
  { file: "iowa-electricity.csv", title: "Iowa electricity", detail: "Generation by source, 2001 to 2017. EIA." },
  { file: "us-employment.csv", title: "U.S. jobs", detail: "Monthly employment by sector, 2006 to 2015. BLS." },
];

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

const KIND = { number: "Number", time: "Date", category: "Category", text: "Text" } as const;

type Busy = { name: string; step: string } | null;

function TryIt({ onOpen, busy, error }: { onOpen: (name: string, bytes: Uint8Array) => void; busy: Busy; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const read = async (file: File) => onOpen(file.name, new Uint8Array(await file.arrayBuffer()));
  const sample = async (file: string) => onOpen(file, new Uint8Array(await (await fetch(`/samples/${file}`)).arrayBuffer()));
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) void read(file);
  };
  return (
    <section id="try" className="try" aria-labelledby="try-title">
      <h2 id="try-title">Try it with your own file.</h2>
      <p className="lede">Nothing to install and no account. Your file stays on this computer.</p>
      <div
        className={`drop ${over ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        {busy ? (
          <p className="busy" role="status">
            <span className="spinner" aria-hidden="true" />
            {busy.step} in <strong>{busy.name}</strong>…
          </p>
        ) : (
          <>
            <button type="button" className="primary big" onClick={() => input.current?.click()}>
              Choose a file
            </button>
            <span className="drop-hint">or drop it anywhere in this box. CSV, Excel, JSON or Parquet.</span>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept={ACCEPTED}
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void read(f);
            e.target.value = "";
          }}
        />
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="samples">
        <p>No file handy? Open a real public dataset:</p>
        <ul>
          {SAMPLES.map((s) => (
            <li key={s.file}>
              <button type="button" disabled={!!busy} onClick={() => void sample(s.file)}>
                <strong>{s.title}</strong>
                <span>{s.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Landing({ onOpen, busy, error }: { onOpen: (name: string, bytes: Uint8Array) => void; busy: Busy; error?: string }) {
  const sample = useSample();
  const [hero, setHero] = useState(0);
  const [finds, setFinds] = useState(-1);
  const [asks, setAsks] = useState(-1);
  const shown = sample?.insights.filter((i) => ["trend", "breakdown", "relationship"].includes(i.id)) ?? [];
  const top = sample?.example.rows[0];
  const bottom = sample?.example.rows.at(-1);
  const goTry = () => document.getElementById("try")?.scrollIntoView({ behavior: "smooth" });

  return (
    <main className="story">
      <header className="topbar">
        <span className="brand">
          <span className="logo" aria-hidden="true" />
          Pocket Analyst
        </span>
        <button type="button" className="primary small" onClick={goTry}>
          Try it free
        </button>
      </header>

      {/* Hero: the cells of a spreadsheet become a chart, then a story. */}
      <Scene screens={2.6} steps={3} className="hero" onStep={setHero}>
        <HeroCanvas step={hero} />
        <div className="hero-copy">
          <h1>
            <Line at={0}>Drop a spreadsheet.</Line>
            <Line at={0} d={2} className="dim">
              Get the story.
            </Line>
          </h1>
          <p className="lede rise at-0" style={{ ["--d" as string]: 4 }}>
            Pocket Analyst charts your data, points out what stands out and answers questions in plain English. All of it
            runs in your browser.
          </p>
          <div className="cta rise at-0" style={{ ["--d" as string]: 6 }}>
            <button type="button" className="primary big" onClick={goTry}>
              Try it with your file
            </button>
            <span className="scroll-hint">or scroll to see how it works</span>
          </div>
          <ol className="hero-steps" aria-label="What happens to your file">
            {["Your raw rows", "become the numbers that matter", "and the story behind them"].map((s, i) => (
              <li key={s} className={hero >= i ? "on" : undefined}>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </Scene>

      {/* 1. It reads every column */}
      <Scene id="reads" screens={2} steps={2} className="chapter">
        <div className="chapter-grid">
          <div>
            <p className="eyebrow rise at-0">01 / Reads</p>
            <h2>
              <Line at={0}>It reads every</Line>
              <Line at={0} d={1}>
                column for you.
              </Line>
            </h2>
            <p className="body rise at-0" style={{ ["--d" as string]: 3 }}>
              Dates, numbers, categories, blanks. DuckDB, a full SQL database, loads your file inside this tab and works out
              what each column is.
            </p>
            {sample ? (
              <dl className="counters rise at-1">
                <div>
                  <dt>Rows</dt>
                  <dd>{fmt(sample.profile.rows)}</dd>
                </div>
                <div>
                  <dt>Columns</dt>
                  <dd>{sample.profile.columns.length}</dd>
                </div>
                <div>
                  <dt>Loaded in</dt>
                  <dd>your browser</dd>
                </div>
              </dl>
            ) : null}
          </div>
          <div className="sheet rise at-0" style={{ ["--d" as string]: 2 }}>
            {sample ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      {sample.profile.columns.map((c, i) => (
                        <th key={c.name} scope="col">
                          {c.name}
                          <span className={`kind k-${c.kind} pop at-1`} style={{ ["--d" as string]: i }}>
                            {KIND[c.kind]}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sample.rows.map((r, i) => (
                      <tr key={i} className="rise at-0" style={{ ["--d" as string]: 3 + i }}>
                        {sample.profile.columns.map((c) => {
                          const v = r[c.name];
                          return <td key={c.name}>{v instanceof Date ? v.toISOString().slice(0, 10) : String(v)}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="skeleton" />
            )}
            <p className="caption">Seattle weather, 2012 to 2015 (NOAA). Loaded for real in this page.</p>
          </div>
        </div>
      </Scene>

      {/* 2. It finds what stands out: three real findings, one per step */}
      <Scene id="finds" screens={3.4} steps={3} className="chapter" onStep={setFinds}>
        <div className="finds-head">
          <p className="eyebrow">02 / Finds</p>
          <h2 className="small-h">It finds what stands out, and shows its work.</h2>
        </div>
        {shown.map((ins, i) => (
          <Frame key={ins.id} a={i} b={i} className="find">
            <h3>
              <Line at={i}>{ins.title}</Line>
            </h3>
            <p className={`body rise at-${i}`} style={{ ["--d" as string]: 2 }}>
              {ins.note}
            </p>
            <div className="find-chart">
              {ins.chart.kind !== "table" && finds >= i ? <Chart key={`${ins.id}-${finds === i}`} spec={ins.chart} height={340} label={ins.title} /> : null}
            </div>
            <pre className={`find-sql rise at-${i}`} style={{ ["--d" as string]: 5 }}>
              <code>{ins.sql}</code>
            </pre>
          </Frame>
        ))}
        {!sample ? <div className="skeleton tall" /> : null}
      </Scene>

      {/* 3. Ask in plain English */}
      <Scene id="asks" screens={3} steps={3} className="chapter" onStep={setAsks}>
        <div className="chapter-grid">
          <div>
            <p className="eyebrow rise at-0">03 / Asks</p>
            <h2>
              <Line at={0}>Ask it anything,</Line>
              <Line at={0} d={1}>
                in plain English.
              </Line>
            </h2>
            <p className="body rise at-0" style={{ ["--d" as string]: 3 }}>
              A small AI model running on your own graphics card turns your question into SQL. The query runs on your data and
              the answer comes with the chart and the exact query, so you can check it.
            </p>
            <p className="caption rise at-0" style={{ ["--d" as string]: 4 }}>
              Example. This question and query are written ahead of time for the demo; the numbers are computed live from the
              sample. In the app, the AI writes both.
            </p>
          </div>
          <div className="chat">
            <p className="q">
              <Typed text={EXAMPLE_QUESTION} active={asks >= 0} />
            </p>
            {sample ? (
              <>
                <pre className={`sql-typed rise at-1`}>
                  <code>
                    <Typed text={sample.example.sql} active={asks >= 1} speed={9} />
                  </code>
                </pre>
                <div className="rise at-2">
                  {top && bottom ? (
                    <p className="answer-line">
                      {cap(label(String(top.weather)))} days were the warmest, with an average high of {fmt(Number(top.avg_high))}°C.{" "}
                      {cap(label(String(bottom.weather)))} days were the coldest, at {fmt(Number(bottom.avg_high))}°C.
                    </p>
                  ) : null}
                  {asks >= 2 ? (
                    <Chart
                      key="ask"
                      height={240}
                      label="Average high by weather"
                      spec={{ kind: "bar", categories: sample.example.rows.map((r) => String(r.weather)), values: sample.example.rows.map((r) => Number(r.avg_high)), valueLabel: "Average high (°C)" }}
                    />
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </Scene>

      {/* 4. Private by design */}
      <Scene id="private" screens={2} steps={2} className="chapter private">
        <div className="private-inner">
          <p className="eyebrow rise at-0">04 / Private</p>
          <h2 className="huge">
            <Line at={0}>0 bytes</Line>
            <Line at={0} d={1} className="dim">
              uploaded.
            </Line>
          </h2>
          <ul className="facts">
            {[
              ["The database runs in this tab", "DuckDB compiled to WebAssembly. Your file goes from the picker into it, nowhere else."],
              ["The AI runs on your graphics card", "Qwen2.5 Coder, an open model, through WebGPU. No API key, no server, no cost."],
              ["Every number can be checked", "Each chart and answer comes with the SQL that produced it."],
            ].map(([t, d], i) => (
              <li key={t} className="rise at-1" style={{ ["--d" as string]: i * 2 }}>
                <strong>{t}</strong>
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </Scene>

      <TryIt onOpen={onOpen} busy={busy} error={error} />
      <footer className="foot">
        Pocket Analyst by Arnav Chachra. Sample data: NOAA, EIA and BLS (public domain), via vega-datasets.
      </footer>
    </main>
  );
}
