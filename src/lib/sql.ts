/** Quote an identifier for DuckDB. */
export const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

const FORBIDDEN =
  /\b(insert|update|delete|drop|create|alter|attach|detach|copy|install|load|pragma|export|import|call|set|reset|checkpoint|vacuum|truncate|grant|revoke)\b|read_[a-z_]+\s*\(|\b(glob|httpfs)\b/i;

/**
 * Checks SQL written by the model before it runs: one read-only SELECT (or
 * WITH … SELECT) over the loaded table, no file or network access. Returns the
 * cleaned statement wrapped in a row limit, or a reason it was refused.
 */
export function guardSql(raw: string, limit = 500): { ok: true; sql: string } | { ok: false; reason: string } {
  let sql = raw.trim().replace(/^```(?:sql)?/i, "").replace(/```$/, "").trim();
  sql = sql.replace(/;+\s*$/, "");
  if (!sql) return { ok: false, reason: "The query was empty." };
  if (sql.includes(";")) return { ok: false, reason: "Only one statement is allowed." };
  if (!/^(select|with)\b/i.test(sql)) return { ok: false, reason: "Only SELECT queries can run." };
  const stripped = sql.replace(/'(?:[^']|'')*'/g, "''");
  if (FORBIDDEN.test(stripped)) return { ok: false, reason: "The query tried to do something other than read the table." };
  return { ok: true, sql: `SELECT * FROM (${sql}) AS answer LIMIT ${limit}` };
}
