# Pocket Analyst

Drop in a spreadsheet and get the story: Pocket Analyst profiles every column, charts what stands out, and answers
questions in plain English. It runs entirely in your browser. Your file is never uploaded.

## The front page

The landing page is a scroll story, built on the real engine. The hero's cells (Seattle's monthly highs from the sample)
reorganise from a spreadsheet into a bar chart and then a line as you scroll. Each chapter pins while you scroll through
it: the sample loads into DuckDB for real, its columns get typed, the actual findings and their SQL appear one by one, and
an example question types out with a query that runs live on the sample. The example question and query are written
ahead of time and labelled as such; in the app the model writes them. On phones the chapters stack and play in turn.

## What it does

| | |
| --- | --- |
| **Reads your file** | CSV, TSV, JSON and Parquet, loaded straight into [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview) in the tab. Excel (.xlsx) uses DuckDB's excel extension, which DuckDB downloads the first time. |
| **Finds what stands out** | A trend over time (one line per category for panel data), the biggest category, how one number is spread out and how many values are unusual, the strongest link between two numbers, and a correlation map. Every headline number comes from a SQL query, and every chart shows that query. |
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
weather (NOAA), Iowa electricity by source (EIA) and U.S. employment by sector (BLS). See `public/samples/SOURCES.md`.

## Limits

- The 1.5B model writes good SQL for direct questions about one table; multi-step questions can fail or need rephrasing.
- Very large files are limited by the browser's memory.
- Column types come from DuckDB's detection; dates written as text (like "Jan 1 2000") stay text.
