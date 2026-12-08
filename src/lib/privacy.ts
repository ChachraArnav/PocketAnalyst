/**
 * Counts what this page sends over the network: the body of every fetch,
 * XMLHttpRequest, beacon and WebSocket message made from the page. Downloads
 * (the database engine, the AI model, the sample files) have no body, so they
 * count as requests but add no bytes sent.
 */
type Listener = (s: Stats) => void;
export interface Stats {
  requests: number;
  bytesSent: number;
}

const stats: Stats = { requests: 0, bytesSent: 0 };
const listeners = new Set<Listener>();
let installed = false;

export function sizeOf(body: unknown): number {
  if (body === null || body === undefined) return 0;
  if (typeof body === "string") return new TextEncoder().encode(body).byteLength;
  if (body instanceof Blob) return body.size;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  if (body instanceof URLSearchParams) return new TextEncoder().encode(body.toString()).byteLength;
  if (body instanceof FormData) {
    let n = 0;
    body.forEach((v, k) => (n += sizeOf(k) + (typeof v === "string" ? sizeOf(v) : v.size)));
    return n;
  }
  // A stream or anything else we can't measure counts as sent, never as zero.
  return 1;
}

function record(bytes: number) {
  stats.requests += 1;
  stats.bytesSent += bytes;
  const snap = { ...stats };
  listeners.forEach((l) => l(snap));
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  l({ ...stats });
  return () => listeners.delete(l);
}

export function current(): Stats {
  return { ...stats };
}

export function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const fetch0 = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ?? (input instanceof Request && input.body ? input.body : null);
    record(sizeOf(body));
    return fetch0(input, init);
  };

  const send0 = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
    record(body instanceof Document ? 1 : sizeOf(body));
    return send0.call(this, body as XMLHttpRequestBodyInit | null | undefined);
  };

  if (navigator.sendBeacon) {
    const beacon0 = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      record(sizeOf(data));
      return beacon0(url, data);
    };
  }

  const ws0 = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data: string | ArrayBufferLike | Blob | ArrayBufferView) {
    record(sizeOf(data));
    return ws0.call(this, data);
  };
}
