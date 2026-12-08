import type { Insight, Profile, Row } from "../../lib/types";
import data from "./sample.json";

export { EXAMPLE_QUESTION, EXAMPLE_SQL } from "./example";

export interface Sample {
  profile: Profile;
  insights: Insight[];
  rows: Row[];
  example: { sql: string; rows: Row[] };
}

/**
 * The Seattle sample's real report, precomputed by the same pipeline (see
 * tests/story-data.test.ts), so the story never loads anything into the table
 * a visitor's own file goes into.
 */
const sample = data as unknown as Sample;

export function useSample(): Sample {
  return sample;
}
