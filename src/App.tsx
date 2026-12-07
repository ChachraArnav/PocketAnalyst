import { useCallback, useState } from "react";
import { Landing } from "./components/Landing";
import { Report } from "./components/Report";
import { browserDb, loadFile } from "./lib/db";
import { buildInsights } from "./lib/insights";
import { examples, preview, profile } from "./lib/profile";
import type { Insight, Profile, Row } from "./lib/types";

export interface Loaded {
  name: string;
  profile: Profile;
  insights: Insight[];
  preview: Row[];
  examples: Record<string, string[]>;
}

type Screen = { kind: "landing"; error?: string } | { kind: "loading"; name: string; step: string } | { kind: "report"; data: Loaded };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: "landing" });

  const open = useCallback(async (name: string, bytes: Uint8Array) => {
    try {
      setScreen({ kind: "loading", name, step: "Reading the file" });
      await loadFile(name, bytes);
      setScreen({ kind: "loading", name, step: "Profiling every column" });
      const p = await profile(browserDb);
      if (p.rows === 0) throw new Error("That file has no rows.");
      setScreen({ kind: "loading", name, step: "Looking for what stands out" });
      const [insights, rows, ex] = await Promise.all([buildInsights(browserDb, p), preview(browserDb), examples(browserDb, p.columns)]);
      setScreen({ kind: "report", data: { name, profile: p, insights, preview: rows, examples: ex } });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setScreen({ kind: "landing", error: error instanceof Error ? error.message : String(error) });
    }
  }, []);

  if (screen.kind === "report") return <Report data={screen.data} onReset={() => setScreen({ kind: "landing" })} />;
  return <Landing onOpen={open} busy={screen.kind === "loading" ? screen : null} error={screen.kind === "landing" ? screen.error : undefined} />;
}
