/** Numbers for people: compact when large, a few significant digits when small. */
export function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  const abs = Math.abs(n);
  if (abs >= 1e6) return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  if (abs >= 1000) return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(n);
  if (abs >= 10) return new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(n);
  if (abs === 0) return "0";
  return new Intl.NumberFormat("en", { maximumSignificantDigits: 3 }).format(n);
}

export function pct(n: number): string {
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n)}%`;
}

/** Column names as people read them: snake_case and camelCase become words. */
export function label(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

/** A period label from a date value and the grain it was truncated to. */
export function periodLabel(value: unknown, grain: "day" | "month" | "year"): string {
  const d = value instanceof Date ? value : new Date(typeof value === "number" ? value : String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  const opts: Intl.DateTimeFormatOptions =
    grain === "year" ? { year: "numeric", timeZone: "UTC" } : grain === "month" ? { month: "short", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("en", opts).format(d);
}
