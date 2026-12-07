import { useRef, useState, type DragEvent } from "react";
import { ACCEPTED } from "../lib/db";

const SAMPLES = [
  { file: "seattle-weather.csv", title: "Seattle weather", detail: "Daily, 2012 to 2015. NOAA." },
  { file: "iowa-electricity.csv", title: "Iowa electricity", detail: "Generation by source, 2001 to 2017. EIA." },
  { file: "us-employment.csv", title: "U.S. jobs", detail: "Monthly employment by sector, 2006 to 2015. BLS." },
];

/** The opening composition: a report assembling itself. Decorative. */
function Picture() {
  return (
    <svg className="picture" viewBox="0 0 520 420" aria-hidden="true">
      <defs>
        <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#00a888" stopOpacity="0.35" />
          <stop offset="1" stopColor="#00a888" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="card c1">
        <rect x="20" y="30" width="330" height="200" rx="14" />
        <text x="44" y="66">Hottest month: Jul 2015, 28.1°C</text>
        <path className="area" d="M44 196 C80 190 100 170 130 160 S190 120 220 96 S280 110 326 132 L326 210 L44 210 Z" fill="url(#fill)" />
        <path className="line" d="M44 196 C80 190 100 170 130 160 S190 120 220 96 S280 110 326 132" />
        <circle className="dot" cx="220" cy="96" r="5" />
      </g>
      <g className="card c2">
        <rect x="250" y="170" width="250" height="170" rx="14" />
        <text x="272" y="204">Rain: 44% of days</text>
        {[64, 46, 30, 18, 10].map((w, i) => (
          <rect key={i} className={`bar b${i}`} x="272" y={222 + i * 22} width={w * 3} height="12" rx="4" fill={i === 0 ? "#00a888" : "#2f5f57"} />
        ))}
      </g>
      <g className="card c3">
        <rect x="40" y="260" width="190" height="130" rx="14" />
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <rect key={`${r}${c}`} className="cell" x={64 + c * 46} y={282 + r * 32} width="40" height="26" rx="4" fill={["#338ced", "#3a4644", "#e76624", "#3a4644", "#338ced", "#2b5f9e", "#e76624", "#2b5f9e", "#338ced"][r * 3 + c]} style={{ animationDelay: `${1.4 + (r * 3 + c) * 0.06}s` }} />
          )),
        )}
      </g>
    </svg>
  );
}

export function Landing({ onOpen, busy, error }: { onOpen: (name: string, bytes: Uint8Array) => void; busy: { name: string; step: string } | null; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const read = async (file: File) => onOpen(file.name, new Uint8Array(await file.arrayBuffer()));
  const sample = async (file: string) => {
    const r = await fetch(`/samples/${file}`);
    onOpen(file, new Uint8Array(await r.arrayBuffer()));
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) void read(file);
  };

  return (
    <main className="landing">
      <header className="brand">
        <span className="logo" aria-hidden="true" />
        Pocket Analyst
      </header>
      <section className="hero">
        <div className="hero-copy">
          <h1>
            Drop a spreadsheet.
            <br />
            <span>Get the story.</span>
          </h1>
          <p className="lede">
            Pocket Analyst charts your data, points out what stands out and answers questions in plain English. It runs
            entirely in your browser: your file is never uploaded anywhere.
          </p>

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
                <button type="button" className="primary" onClick={() => input.current?.click()}>
                  Choose a file
                </button>
                <span className="drop-hint">or drop it here. CSV, Excel, JSON or Parquet.</span>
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
            <p>No file handy? Try a real public dataset:</p>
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
        </div>
        <Picture />
      </section>
      <footer className="foot">
        DuckDB runs the numbers in your browser; a small open model (Qwen2.5 Coder) answers questions on your own GPU. Every
        chart shows the SQL behind it.
      </footer>
    </main>
  );
}
