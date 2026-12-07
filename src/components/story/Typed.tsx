import { useEffect, useState } from "react";

/** Types `text` out once `active` turns on; instant with reduced motion. */
export function Typed({ text, active, speed = 28, className }: { text: string; active: boolean; speed?: number; className?: string }) {
  const [reduce] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active || reduce) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setN(i);
      if (i >= text.length) window.clearInterval(id);
    }, speed);
    return () => window.clearInterval(id);
  }, [active, text, speed, reduce]);
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, active ? (reduce ? text.length : n) : 0)}
        {active && !reduce && n < text.length ? <span className="caret" /> : null}
      </span>
    </span>
  );
}
