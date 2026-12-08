# Pocket Analyst

Drop in a spreadsheet and get the story: Pocket Analyst profiles every column, charts what stands out, and answers
questions in plain English. It runs entirely in your browser. Your file is never uploaded.

## The front page

The opening is one continuous three.js shot driven by scroll: a messy spreadsheet's cells straighten into a grid, rise
into a bar chart of Seattle's real monthly highs, flow into a 48-month line with one change picked out, and assemble
into the app. The feature sections below it use real screenshots of the app. Without WebGL it shows a still instead.

## What it does

| | |
| --- | --- |
| **Reads your file** | CSV, TSV, JSON and Parquet, loaded straight into [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview) in the tab. Excel (.xlsx) uses DuckDB's excel extension, which DuckDB downloads the first time. |
| **Finds what stands out** | A trend over time (one line per category for panel data), the biggest category, how one number is spread out and how many values are unusual, the strongest link between two numbers, and a correlation map. Every headline number comes from a SQL query, and every chart shows that query. |
| **Fixes messy data** | Finds duplicate rows, blank cells, values spelled more than one way ("West", "west "), and numbers or dates stored as text. Each fix is one click, shows its SQL, and can be undone. |
| **Explains changes** | Click any point on the trend to see why it moved from the period before. The change is split by every category column, exactly: for totals each group's own change, for averages a shift-share split (the group's values moving plus its share of rows moving), so the parts always add up to the total. |
| **Joins two files** | Add a second file and it finds the column the two share (matching ignores capitals and spaces), says how many rows match and whether rows would multiply, and adds the new columns. Undo works here too. |
| **Saves the report** | One self-contained HTML file with every finding, each chart as SVG, the SQL, and the data as a CSV link for files up to 50,000 rows. No scripts, no server. |
| **Shows what it sends** | A live meter counts the body of every fetch, form post, beacon and WebSocket message the page makes. Downloads (the engine, the model) send nothing. |
| **Answers questions** | A small open model (Qwen2.5 Coder 1.5B, via [WebLLM](https://github.com/mlc-ai/web-llm) on WebGPU) writes a DuckDB query for your question. The query is checked (one read-only SELECT, no file access) and run on your data, then the model explains the result in two sentences using only the result's numbers. If a query fails, the error goes back to the model once. |

The model only ever writes the SQL and the explanation; the numbers always come from running the query.

## How the automatic report picks its charts

- **Trend:** the first date column. The grain is never finer than the data (monthly data stays monthly) and coarse
  enough for at most 120 points. With a category of up to 6 values and one row per period per category, it draws one
  line per category. Otherwise it picks the smoothest number column over time, summed when the name says it adds up
  (sales, count, generation…) and averaged otherwise.
- **Breakdown:** the category with the fewest blanks, as totals of an additive column or as row counts. Top 9 plus Other.
- **Distribution:** a 24-bin histogram, the middle half (quartiles), and values more than 1.5× the middle range away.
- **Relationship:** Pearson correlation for every pair of number columns in one query; the strongest pair with |r| ≥ 0.3
  gets a scatter plot of a 1,500-row sample, with the caveat that correlation isn't causation.

## Colours

Pocket Analyst has its own palette: deep green-black with an aqua accent. Chart colours are a fixed order of eight hues
checked with a colour-vision-deficiency validator on the dark surface (adjacent pairs ΔE ≥ 10 for common colour
blindness, ≥ 22 for normal vision).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests, including the insight engine on real data in DuckDB
npm run lint
npm run build
```

Asking questions needs WebGPU (recent Chrome or Edge on a laptop or desktop). The model downloads once (about 1 GB) and
is cached by the browser. Everything else works in any modern browser.

## Sample data

Three public-domain U.S. government datasets, from [vega-datasets](https://github.com/vega/vega-datasets): Seattle
weather (NOAA), Iowa electricity by source (EIA) and U.S. employment by sector (BLS). Two more are made up for the demo:
an orders file with mistakes left in on purpose, and a regional targets file to join it with. See
`public/samples/SOURCES.md`.

## Limits

- The 1.5B model writes good SQL for direct questions about one table; multi-step questions can fail or need rephrasing.
- Very large files are limited by the browser's memory.
- Column types come from DuckDB's detection. Dates and numbers stored as text are offered as fixes; dates where every
  day is 12 or less can't tell month from day, and the fix says so.
- The privacy meter counts what the page itself sends. The engine's and model's background workers only download.
