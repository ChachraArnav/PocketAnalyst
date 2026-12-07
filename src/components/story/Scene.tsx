import { useEffect, useRef, useState, type ReactNode } from "react";

/** Pinned scenes need a laptop-sized screen; smaller screens get the same content stacked. */
function useRoomy() {
  const q = "(min-width: 900px) and (min-height: 620px)";
  const [roomy, setRoomy] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setRoomy(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return roomy;
}

/**
 * A chapter of the story. On big screens it pins for `screens` viewports and
 * scroll picks the step; on small screens it scrolls normally and plays its
 * steps one after another once it's in view. Either way the section gets
 * `on-0 … on-N` classes and timed CSS does the motion. `onStep` lets canvas or
 * chart children follow along.
 */
export function Scene({
  id,
  screens,
  steps,
  className,
  onStep,
  children,
}: {
  id?: string;
  screens: number;
  steps: number;
  className?: string;
  onStep?: (step: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const roomy = useRoomy();
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  }, [onStep]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let current = -1;
    const frames = (step: number) => {
      for (const f of el.querySelectorAll<HTMLElement>("[data-frame]")) {
        const [a, b] = f.dataset.frame!.split(",").map(Number);
        f.classList.toggle("is-live", !roomy || (step >= a && step <= b));
        f.classList.toggle("is-past", roomy && step > b);
      }
    };
    const set = (step: number) => {
      if (step === current) return;
      current = step;
      for (let k = 0; k < steps; k++) el.classList.toggle(`on-${k}`, k <= step);
      frames(step);
      stepRef.current?.(step);
    };
    // Content that arrives later (the sample's charts) joins the current step.
    const mo = new MutationObserver(() => frames(current));
    mo.observe(el, { childList: true, subtree: true });
    if (!roomy) {
      // Small screens: play every step in turn once the chapter is in view.
      let timer = 0;
      const io = new IntersectionObserver(([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        let k = 0;
        const next = () => {
          set(k);
          if (++k < steps) timer = window.setTimeout(next, 700);
        };
        next();
      }, { rootMargin: "0px 0px -20% 0px" });
      io.observe(el);
      return () => {
        io.disconnect();
        mo.disconnect();
        window.clearTimeout(timer);
      };
    }
    let raf = 0;
    const apply = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      const p = span > 0 ? Math.min(0.9999, Math.max(0, -r.top / span)) : 0;
      set(Math.floor(p * steps));
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    apply();
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
    };
  }, [roomy, steps]);

  return (
    <section id={id} ref={ref} className={`scene ${roomy ? "pinned" : "flat"} ${className ?? ""}`} style={roomy ? { height: `${screens * 100}svh` } : undefined}>
      <div className="stage">{children}</div>
    </section>
  );
}

/** A layer of a scene, live for steps a..b (always shown when the scene is stacked). */
export function Frame({ a, b, className, children }: { a: number; b: number; className?: string; children: ReactNode }) {
  return (
    <div data-frame={`${a},${b}`} className={`frame ${className ?? ""}`}>
      {children}
    </div>
  );
}

/** Text that slides up from behind an edge when step `at` arrives. */
export function Line({ at, d = 0, className, children }: { at: number; d?: number; className?: string; children: ReactNode }) {
  return (
    <span className={`mask ${className ?? ""}`}>
      <span className={`mask-in at-${at}`} style={{ ["--d" as string]: d }}>
        {children}
      </span>
    </span>
  );
}
