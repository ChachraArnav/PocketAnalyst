import { useCallback, useRef, useState, type DragEvent } from "react";
import { ACCEPTED } from "../lib/db";
import { Film } from "./hero/Film";
import { useSmoothScroll } from "../lib/smoothScroll";
import { PrivacyMeter } from "./PrivacyMeter";

const SAMPLES = [
  { file: "seattle-weather.csv", title: "Seattle weather", detail: "Daily, 2012 to 2015. NOAA." },
  { file: "school-supply-orders.csv", title: "Messy orders", detail: "Made-up sales with typical mistakes to fix." },
  { file: "iowa-electricity.csv", title: "Iowa electricity", detail: "Generation by source, 2001 to 2017. EIA." },
  { file: "us-employment.csv", title: "U.S. jobs", detail: "Monthly employment by sector, 2006 to 2015. BLS." },
];

type Busy = { name: string; step: string } | null;

function TryIt({ onOpen, busy, error }: { onOpen: (name: string, bytes: Uint8Array) => void; busy: Busy; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const read = async (file: File) => onOpen(file.name, new Uint8Array(await file.arrayBuffer()));
  const sample = async (file: string) => onOpen(file, new Uint8Array(await (await fetch(`${import.meta.env.BASE_URL}samples/${file}`)).arrayBuffer()));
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
        <p>No file handy? Open a sample:</p>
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

const FEATURES = [
  {
    id: "fix",
    title: "It fixes the mess first.",
    body: "Duplicate rows, “West” next to “west ”, prices saved as text, blank cells. Pocket Analyst finds them as the file opens and fixes each in one click, with the SQL shown and an undo.",
    shot: "shots/fix.jpg",
    alt: "A list of four problems found in an orders file, each with a Fix it button.",
  },
  {
    id: "why",
    title: "Then tells you why a number moved.",
    body: "Click any point on a trend. It splits the change from the period before by every category in the file, exactly, so the parts add up to the total. Most tools stop at the chart.",
    shot: "shots/why.jpg",
    alt: "A monthly temperature chart with one month selected and bars showing which kind of weather drove the change.",
  },
  {
    id: "join",
    title: "Two files? It joins them.",
    body: "Add a second file and it finds the column they share, tells you how many rows match, and adds the new columns. Save the whole report as one HTML file that opens anywhere.",
    shot: "shots/join.jpg",
    alt: "A panel suggesting to match two files on their region column, with 100% of rows matching.",
  },
  {
    id: "private",
    title: "And none of it leaves your computer.",
    body: "The database and the AI model run inside this tab. A live meter counts every byte the page sends, so you can check for yourself. Plain-English questions need Chrome or Edge with WebGPU.",
    shot: "shots/meter.jpg",
    alt: "The privacy meter open, reading 0 bytes sent.",
  },
];

export function Landing({ onOpen, busy, error }: { onOpen: (name: string, bytes: Uint8Array) => void; busy: Busy; error?: string }) {
  const [flat, setFlat] = useState(false);
  useSmoothScroll();
  const goTry = () => document.getElementById("try")?.scrollIntoView({ behavior: "smooth" });
  const fallback = useCallback(() => setFlat(true), []);
  const cta = (
    <div className="film-row">
      <button type="button" className="primary big" onClick={goTry}>
        Try it with your file
      </button>
    </div>
  );

  const captions = [
    <>
      <h1>
        Drop a spreadsheet.
        <span className="dim"> Get the story.</span>
      </h1>
      <p>Clean data, charts, and the reasons behind the numbers. All worked out in your browser, so your file never leaves your computer.</p>
      <div className="film-row">
        <button type="button" className="primary big" onClick={goTry}>
          Try it with your file
        </button>
        <span className="film-hint">Scroll to watch it work</span>
      </div>
    </>,
    <>
      <h2>First, it fixes the mess.</h2>
      <p>Duplicates, spelling variants and numbers stored as text, found and fixed in one click.</p>
    </>,
    <>
      <h2>Then it finds what stands out.</h2>
      <p>Seattle's average high, month by month. Every chart comes with the SQL behind it.</p>
    </>,
    <>
      <h2>And tells you why it changed.</h2>
      <p>Click a point on any trend and see which groups drove the rise or the fall.</p>
    </>,
    <>
      <h2>
        All in your browser.
        <span className="dim"> 0 bytes sent.</span>
      </h2>
      {cta}
    </>,
  ];

  return (
    <main className="land">
      <header className="topbar">
        <span className="brand">
          <span className="logo" aria-hidden="true" />
          Pocket Analyst
        </span>
        <span className="topbar-end">
          <PrivacyMeter />
          <button type="button" className="primary small" onClick={goTry}>
            Try it free
          </button>
        </span>
      </header>

      {flat ? (
        <section className="flat-hero">
          {captions[0]}
          <img src={`${import.meta.env.BASE_URL}shots/app.jpg`} alt="The Pocket Analyst report for a Seattle weather file." width={1920} height={1200} />
        </section>
      ) : (
        <Film captions={captions} onFallback={fallback} />
      )}

      <section className="features" aria-label="What it does">
        {FEATURES.map((f) => (
          <article key={f.id} className="feature">
            <div className="feature-text">
              <h2>{f.title}</h2>
              <p>{f.body}</p>
            </div>
            <figure>
              <img src={import.meta.env.BASE_URL + f.shot} alt={f.alt} loading="lazy" />
            </figure>
          </article>
        ))}
      </section>

      <TryIt onOpen={onOpen} busy={busy} error={error} />
      <footer className="foot">
        Pocket Analyst by Arnav Chachra. Sample data: NOAA, EIA and BLS (public domain), via vega-datasets; the orders and targets samples are made up.
      </footer>
    </main>
  );
}
