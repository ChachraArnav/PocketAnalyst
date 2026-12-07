import { useEffect, useState } from "react";
import { browserDb, loadFile } from "../../lib/db";
import { buildInsights } from "../../lib/insights";
import { preview, profile } from "../../lib/profile";
import type { Insight, Profile, Row } from "../../lib/types";

export interface Sample {
  profile: Profile;
  insights: Insight[];
  rows: Row[];
  example: { sql: string; rows: Row[] };
}

/** The example the story shows: asked of the sample, and run live in DuckDB. */
export const EXAMPLE_QUESTION = "Which kind of weather has the warmest days?";
export const EXAMPLE_SQL = `SELECT weather,
       round(avg(temp_max), 1) AS avg_high,
       count(*) AS days
FROM data
GROUP BY weather
ORDER BY avg_high DESC`;

let cached: Promise<Sample> | null = null;

/**
 * Loads the Seattle sample into DuckDB once, after the page has painted, and
 * runs the real report on it, so every chart in the story is live output.
 */
function load(): Promise<Sample> {
  cached ??= (async () => {
    const bytes = new Uint8Array(await (await fetch("/samples/seattle-weather.csv")).arrayBuffer());
    await loadFile("seattle-weather.csv", bytes);
    const p = await profile(browserDb);
    const [insights, rows, example] = await Promise.all([buildInsights(browserDb, p), preview(browserDb, 8), browserDb.query(EXAMPLE_SQL)]);
    return { profile: p, insights, rows, example: { sql: EXAMPLE_SQL, rows: example } };
  })();
  return cached;
}

export function useSample() {
  const [sample, setSample] = useState<Sample | null>(null);
  useEffect(() => {
    let alive = true;
    const id = window.setTimeout(() => {
      load().then((s) => alive && setSample(s)).catch((e) => console.warn("The story's sample didn't load", e));
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, []);
  return sample;
}
