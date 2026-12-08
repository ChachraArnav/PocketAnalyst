import { useCallback, useState } from "react";
import { Landing } from "./components/Landing";
import { Report } from "./components/Report";
import { browserDb, loadFile } from "./lib/db";
import { findIssues, resetUndo, type Issue } from "./lib/clean";
import { buildInsights } from "./lib/insights";
import { examples, preview, profile } from "./lib/profile";
import type { Insight, Profile, Row } from "./lib/types";

export interface Loaded {
  name: string;
  profile: Profile;
  insights: Insight[];
  preview: Row[];
  examples: Record<string, string[]>;
  issues: Issue[];
}

/** Profiles the loaded table and builds everything the report shows. */
async function analyse(name: string, onStep: (step: string) => void): Promise<Loaded> {
  onStep("Profiling every column");
  const p = await profile(browserDb);
  if (p.rows === 0) throw new Error("That file has no rows.");
  onStep("Looking for what stands out");
  const [insights, rows, ex, issues] = await Promise.all([buildInsights(browserDb, p), preview(browserDb), examples(browserDb, p.columns), findIssues(browserDb)]);
  return { name, profile: p, insights, preview: rows, examples: ex, issues };
}

type Screen = { kind: "landing"; error?: string } | { kind: "loading"; name: string; step: string } | { kind: "report"; data: Loaded };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: "landing" });

  const open = useCallback(async (name: string, bytes: Uint8Array) => {
    try {
      setScreen({ kind: "loading", name, step: "Reading the file" });
      await resetUndo(browserDb);
      await loadFile(name, bytes);
      const data = await analyse(name, (step) => setScreen({ kind: "loading", name, step }));
      setScreen({ kind: "report", data });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setScreen({ kind: "landing", error: error instanceof Error ? error.message : String(error) });
    }
  }, []);

  const refresh = useCallback(async (name: string) => {
    const data = await analyse(name, () => undefined);
    setScreen({ kind: "report", data });
  }, []);

  if (screen.kind === "report") return <Report data={screen.data} onReset={() => setScreen({ kind: "landing" })} onChanged={() => refresh(screen.data.name)} />;
  return <Landing onOpen={open} busy={screen.kind === "loading" ? screen : null} error={screen.kind === "landing" ? screen.error : undefined} />;
}
