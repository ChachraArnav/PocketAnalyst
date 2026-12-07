import type { Row } from "./types";

/** Text-to-SQL wants a coder model; 1.5B is the smallest that writes reliable DuckDB SQL. */
const MODELS = { f16: "Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC", f32: "Qwen2.5-Coder-1.5B-Instruct-q4f32_1-MLC" };

export type ModelStatus =
  | { state: "idle" }
  | { state: "unsupported"; reason: string }
  | { state: "loading"; fraction: number }
  | { state: "ready" }
  | { state: "error"; message: string };

interface Engine {
  chat: { completions: { create(req: object): Promise<{ choices: { message: { content: string | null } }[] }> } };
}

export async function gpuSupport(): Promise<{ ok: true; f16: boolean } | { ok: false; reason: string }> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
  if (!gpu) return { ok: false, reason: "Asking questions needs WebGPU. Try a recent Chrome or Edge on a laptop." };
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: "No compatible graphics chip was found for the AI." };
    return { ok: true, f16: adapter.features.has("shader-f16") };
  } catch {
    return { ok: false, reason: "WebGPU is turned off in this browser." };
  }
}

/** The in-browser model. Loads on demand, one request at a time, restarts itself after a crash. */
export class Llm {
  private engine: Promise<Engine> | null = null;
  private worker: Worker | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<(s: ModelStatus) => void>();
  current: ModelStatus = { state: "idle" };

  subscribe(fn: (s: ModelStatus) => void) {
    this.listeners.add(fn);
    fn(this.current);
    return () => void this.listeners.delete(fn);
  }

  private set(s: ModelStatus) {
    this.current = s;
    for (const fn of this.listeners) fn(s);
  }

  load() {
    if (this.engine) return this.engine;
    this.engine = this.start();
    this.engine.catch((e: unknown) => {
      this.engine = null;
      this.set({ state: "error", message: e instanceof Error ? e.message : String(e) });
    });
    return this.engine;
  }

  private async start(): Promise<Engine> {
    const gpu = await gpuSupport();
    if (!gpu.ok) {
      this.set({ state: "unsupported", reason: gpu.reason });
      throw new Error(gpu.reason);
    }
    this.set({ state: "loading", fraction: 0 });
    const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
    this.worker?.terminate();
    this.worker = new Worker(new URL("../workers/llm.worker.ts", import.meta.url), { type: "module" });
    const engine = await CreateWebWorkerMLCEngine(this.worker, gpu.f16 ? MODELS.f16 : MODELS.f32, {
      initProgressCallback: (r) => this.set({ state: "loading", fraction: r.progress }),
    });
    this.set({ state: "ready" });
    return engine as unknown as Engine;
  }

  /** One completion. On a crash the engine is rebuilt and the request retried once. */
  complete(messages: object[], maxTokens: number): Promise<string> {
    const run = this.queue.then(async () => {
      const call = async () => {
        const engine = await this.load();
        const r = await engine.chat.completions.create({ messages, temperature: 0.1, max_tokens: maxTokens });
        return r.choices[0]?.message.content ?? "";
      };
      try {
        return await call();
      } catch (error) {
        console.warn("The model crashed; restarting it.", error);
        this.engine = null;
        return call();
      }
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

export type { Row };
