import { useEffect, useState } from "react";
import { fmt } from "../lib/format";
import { subscribe, type Stats } from "../lib/privacy";

function bytes(n: number) {
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${fmt(n / 1024)} KB`;
  return `${fmt(n / 1024 / 1024)} MB`;
}

/** A live count of the data this page has sent anywhere, with how it's measured. */
export function PrivacyMeter() {
  const [s, setS] = useState<Stats>({ requests: 0, bytesSent: 0 });
  useEffect(() => subscribe(setS), []);
  const clean = s.bytesSent === 0;
  return (
    <details className={`meter ${clean ? "ok" : "warn"}`}>
      <summary>
        <span className="dot" aria-hidden="true" />
        <span>
          <strong>{bytes(s.bytesSent)}</strong> sent
        </span>
      </summary>
      <div className="meter-pop">
        <p>
          <strong>{bytes(s.bytesSent)}</strong> of data has left this tab since it opened, across {s.requests} network {s.requests === 1 ? "request" : "requests"}.
        </p>
        <p>
          This counts the body of every request the page makes: fetches, form posts, beacons and WebSocket messages. Downloads, like the database engine and the AI model, send nothing, so
          they add requests but no bytes. Your file is read straight from your disk into this tab.
        </p>
        <p className="fine">Want proof beyond this counter? Open your browser's developer tools, go to the Network tab, and watch it while you analyse a file.</p>
      </div>
    </details>
  );
}
