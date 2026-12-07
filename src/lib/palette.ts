/**
 * Pocket Analyst's chart colours, validated for the dark surface with the
 * dataviz palette checker (adjacent CVD ΔE ≥ 10, normal-vision ΔE ≥ 22).
 * Fixed order: a series keeps its colour; a ninth folds into "Other".
 */
export const SERIES = ["#00a888", "#e76624", "#338ced", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

export const INK = {
  surface: "#0c1615",
  text: "#e8f1ef",
  muted: "#9db2ae",
  subtle: "#6f8783",
  grid: "#1d2b29",
  axis: "#2b3d3a",
};

/** Diverging: opposite (orange) through unrelated (gray) to together (blue). */
export const DIVERGING = ["#e76624", "#3a4644", "#338ced"];
