import { useEffect, useRef } from "react";

/**
 * The opening picture: hundreds of spreadsheet cells that reorganise into a
 * bar chart, then into a line, as the story moves from step to step. The
 * shapes are real: Seattle's average daily high by month (bars) and month by
 * month from 2012 to 2015 (line), from the sample dataset.
 */
const MONTHS = [8.2, 9.9, 12.4, 15, 19.3, 22.4, 26, 26.1, 21.9, 16.4, 11, 8.2];
const TREND = [7.1, 9.3, 9.6, 14.9, 17.7, 18.7, 22.9, 25.9, 22.9, 15.8, 11.3, 7.2, 6.1, 9.5, 12.7, 14.2, 19.6, 23.3, 26.1, 26.1, 21.4, 14.2, 12.1, 7, 9.6, 8.2, 12.9, 15.5, 19.9, 21.6, 26.9, 26.4, 23.2, 18, 11, 10.1, 10.2, 12.5, 14.4, 15.5, 20, 26.1, 28.1, 26.1, 20.3, 17.5, 9.7, 8.4];

const COLS = 26;
const ROWS = 16;
const N = COLS * ROWS;

type P = { x: number; y: number; a: number; hot: number };

function layouts(w: number, h: number) {
  const pad = Math.min(w, h) * 0.08;
  const cw = (w - pad * 2) / COLS;
  const ch = (h - pad * 2) / ROWS;
  // Step 0: the spreadsheet. Some cells hold "data", most are faint.
  const grid: P[] = Array.from({ length: N }, (_, i) => {
    const c = i % COLS, r = Math.floor(i / COLS);
    const filled = r > 0 && c > 0 && (c * 7 + r * 13) % 5 !== 0;
    return { x: pad + c * cw + cw / 2, y: pad + r * ch + ch / 2, a: r === 0 || c === 0 ? 0.55 : filled ? 0.35 : 0.12, hot: 0 };
  });
  // Step 1: twelve bars, cells stacked by the month's average high.
  const total = MONTHS.reduce((s, v) => s + v, 0);
  const per = MONTHS.map((v) => Math.max(1, Math.round((v / total) * N)));
  while (per.reduce((s, v) => s + v, 0) > N) per[per.indexOf(Math.max(...per))]--;
  while (per.reduce((s, v) => s + v, 0) < N) per[per.indexOf(Math.min(...per))]++;
  const bw = (w - pad * 2) / MONTHS.length;
  const across = 4;
  const cell = (bw * 0.7) / across;
  const bars: P[] = [];
  per.forEach((count, m) => {
    for (let k = 0; k < count; k++) {
      const col = k % across, row = Math.floor(k / across);
      bars.push({ x: pad + m * bw + bw * 0.15 + col * cell + cell / 2, y: h - pad - row * cell - cell / 2, a: 0.9, hot: m === 7 ? 1 : 0 });
    }
  });
  // Step 2: a line through four years of months, with a faint area below.
  const lo = 4, hi = 30;
  const at = (t: number) => {
    const f = t * (TREND.length - 1), i = Math.floor(f), k = f - i;
    const v = TREND[i] + (TREND[Math.min(i + 1, TREND.length - 1)] - TREND[i]) * k;
    return h - pad - ((v - lo) / (hi - lo)) * (h - pad * 2);
  };
  const line: P[] = Array.from({ length: N }, (_, i) => {
    const onLine = i < N * 0.55;
    const t = onLine ? i / (N * 0.55) : ((i * 0.6180339) % 1);
    const x = pad + t * (w - pad * 2);
    const top = at(t);
    const y = onLine ? top : top + ((i * 0.37) % 1) * (h - pad - top);
    return { x, y, a: onLine ? 1 : 0.18, hot: onLine && Math.abs(t - 42 / 47) < 0.015 ? 1 : 0 };
  });
  return [grid, bars, line];
}

export function HeroCanvas({ step }: { step: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stepRef = useRef(step);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, shapes: P[][] = [];
    const cur: P[] = Array.from({ length: N }, () => ({ x: 0, y: 0, a: 0, hot: 0 }));
    let started = false;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      shapes = layouts(w, h);
      if (!started) {
        // Cells start scattered and fly into the spreadsheet on load.
        cur.forEach((p, i) => Object.assign(p, { x: ((i * 97) % 100) / 100 * w, y: ((i * 61) % 100) / 100 * h, a: 0, hot: 0 }));
        started = true;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const goal = shapes[Math.min(2, stepRef.current)];
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const size = Math.max(3, Math.min(w, h) / 70);
      for (let i = 0; i < N; i++) {
        const p = cur[i], g = goal[i];
        // Each cell moves at its own pace, so the shape flows rather than jumps.
        const k = reduce ? 1 : 0.05 + ((i * 7) % 11) / 260;
        p.x += (g.x - p.x) * k;
        p.y += (g.y - p.y) * k;
        p.a += (g.a - p.a) * k;
        p.hot += (g.hot - p.hot) * k;
        const wob = reduce ? 0 : Math.sin(t * 1.4 + i) * 0.6;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.a));
        ctx.fillStyle = p.hot > 0.5 ? "#f1f7f5" : "#00a888";
        ctx.beginPath();
        ctx.roundRect(p.x - size / 2, p.y - size / 2 + wob, size, size, size * 0.3);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="hero-canvas" aria-hidden="true" />;
}
