import { fmt } from "../lib/format";
import type { Row } from "../lib/types";

/** Query results and data previews as a plain, scrollable table. */
export function ResultTable({ rows, columns }: { rows: Row[]; columns: string[] }) {
  const show = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "number" ? fmt(v) : v === null || v === undefined ? "–" : String(v));
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c} className={typeof r[c] === "number" ? "num" : undefined}>
                  {show(r[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

