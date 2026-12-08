export type Row = Record<string, unknown>;

/** Anything that can run SQL against the loaded table `data`. */
export interface Db {
  query(sql: string): Promise<Row[]>;
}

export type Kind = "number" | "time" | "category" | "text";

export interface Column {
  name: string;
  type: string;
  kind: Kind;
  distinct: number;
  nullPct: number;
  min: string | null;
  max: string | null;
}

export interface Profile {
  rows: number;
  columns: Column[];
}

export interface Series {
  name: string;
  values: (number | null)[];
}

export type ChartSpec =
  | { kind: "line"; x: string[]; series: Series[]; yLabel: string }
  | { kind: "bar"; categories: string[]; values: number[]; valueLabel: string }
  | { kind: "hist"; bins: { from: number; to: number; count: number }[]; label: string }
  | { kind: "scatter"; points: [number, number][]; xLabel: string; yLabel: string }
  | { kind: "heatmap"; labels: string[]; matrix: number[][] }
  | { kind: "table"; columns: string[]; rows: Row[] };

/** What a trend line was built from, so a point on it can be explained. */
export interface Drill {
  time: string;
  grain: "day" | "month" | "year";
  measure: string;
  agg: "sum" | "avg";
  /** Period starts as YYYY-MM-DD, in the same order as the chart's x axis. */
  periods: string[];
}

export interface Insight {
  id: string;
  /** The finding itself, in plain English, with numbers from the query. */
  title: string;
  /** What the chart shows, or a caveat. */
  note: string;
  chart: ChartSpec;
  /** The exact SQL that produced the numbers, shown on request. */
  sql: string;
  drill?: Drill;
}
