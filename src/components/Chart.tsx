import { BarChart, HeatmapChart, LineChart, ScatterChart } from "echarts/charts";
import { GridComponent, LegendComponent, MarkAreaComponent, TooltipComponent, VisualMapComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
import { fmt } from "../lib/format";
import { DIVERGING, INK, SERIES } from "../lib/palette";
import type { ChartSpec } from "../lib/types";

echarts.use([LineChart, BarChart, ScatterChart, HeatmapChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, MarkAreaComponent, CanvasRenderer]);

const font = { fontFamily: "Figtree Variable, system-ui, sans-serif", color: INK.muted, fontSize: 12 };
const axis = {
  axisLine: { lineStyle: { color: INK.axis } },
  axisTick: { show: false },
  axisLabel: { ...font },
  splitLine: { lineStyle: { color: INK.grid } },
  nameTextStyle: { ...font },
};
const tooltip = {
  backgroundColor: "rgba(9,18,17,0.96)",
  borderColor: INK.axis,
  textStyle: { color: INK.text, fontFamily: font.fontFamily, fontSize: 13 },
  valueFormatter: (v: unknown) => (typeof v === "number" ? fmt(v) : String(v)),
};

/** ECharts options for each chart kind: thin marks, recessive axes, a tooltip on everything. */
export function optionsFor(spec: Exclude<ChartSpec, { kind: "table" }>, animate: boolean): echarts.EChartsCoreOption {
  const base = { animation: animate, animationDuration: 900, animationEasing: "cubicOut" as const, textStyle: font, color: SERIES };
  switch (spec.kind) {
    case "line": {
      const many = spec.series.length > 1;
      return {
        ...base,
        grid: { left: 8, right: many && spec.series.length <= 4 ? 110 : 16, top: many ? 40 : 16, bottom: 8, containLabel: true },
        legend: many ? { top: 0, left: 0, textStyle: { color: INK.muted }, icon: "roundRect", itemWidth: 12, itemHeight: 4 } : undefined,
        tooltip: { ...tooltip, trigger: "axis", axisPointer: { type: "line", lineStyle: { color: INK.subtle } } },
        xAxis: { type: "category", data: spec.x, boundaryGap: false, ...axis, splitLine: { show: false } },
        yAxis: { type: "value", ...axis, axisLabel: { ...font, formatter: (v: number) => fmt(v) } },
        series: spec.series.map((s, i) => ({
          name: s.name,
          type: "line",
          data: s.values,
          showSymbol: false,
          symbolSize: 8,
          smooth: 0.3,
          smoothMonotone: "x",
          lineStyle: { width: 2 },
          emphasis: { focus: "series" },
          areaStyle: many ? undefined : { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: "rgba(0,168,136,0.28)" }, { offset: 1, color: "rgba(0,168,136,0)" }]) },
          endLabel: many && spec.series.length <= 4 ? { show: true, formatter: s.name, color: INK.text, fontFamily: font.fontFamily } : undefined,
          animationDelay: i * 120,
        })),
      };
    }
    case "bar":
      return {
        ...base,
        grid: { left: 8, right: 56, top: 8, bottom: 8, containLabel: true },
        tooltip: { ...tooltip, trigger: "axis", axisPointer: { type: "shadow", shadowStyle: { color: "rgba(255,255,255,0.04)" } } },
        xAxis: { type: "value", ...axis, axisLabel: { ...font, formatter: (v: number) => fmt(v) } },
        yAxis: { type: "category", data: [...spec.categories].reverse(), ...axis, splitLine: { show: false } },
        series: [
          {
            name: spec.valueLabel,
            type: "bar",
            data: [...spec.values].reverse().map((v, i, arr) => ({ value: v, itemStyle: { color: i === arr.length - 1 ? SERIES[0] : "#2f5f57" } })),
            barMaxWidth: 26,
            itemStyle: { borderRadius: [0, 4, 4, 0] },
            label: { show: true, position: "right", color: INK.muted, fontFamily: font.fontFamily, formatter: (p: { value: number }) => fmt(p.value) },
            animationDelay: (i: number) => i * 60,
          },
        ],
      };
    case "hist":
      return {
        ...base,
        grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
        tooltip: { ...tooltip, trigger: "axis", axisPointer: { type: "shadow", shadowStyle: { color: "rgba(255,255,255,0.04)" } } },
        xAxis: { type: "category", data: spec.bins.map((b) => `${fmt(b.from)}–${fmt(b.to)}`), ...axis, axisLabel: { ...font, interval: 5 }, splitLine: { show: false } },
        yAxis: { type: "value", name: "Rows", ...axis },
        series: [{ name: "Rows", type: "bar", data: spec.bins.map((b) => b.count), barCategoryGap: "8%", itemStyle: { color: SERIES[0], borderRadius: [4, 4, 0, 0] }, animationDelay: (i: number) => i * 25 }],
      };
    case "scatter":
      return {
        ...base,
        grid: { left: 8, right: 16, top: 16, bottom: 28, containLabel: true },
        tooltip: { ...tooltip, trigger: "item", formatter: (p: { value: [number, number] }) => `${spec.xLabel}: ${fmt(p.value[0])}<br/>${spec.yLabel}: ${fmt(p.value[1])}` },
        xAxis: { type: "value", name: spec.xLabel, nameLocation: "middle", nameGap: 26, scale: true, ...axis },
        yAxis: { type: "value", name: spec.yLabel, scale: true, ...axis },
        series: [{ type: "scatter", data: spec.points, symbolSize: 8, itemStyle: { color: SERIES[0], opacity: 0.55, borderColor: INK.surface, borderWidth: 1 } }],
      };
    case "heatmap": {
      const data = spec.matrix.flatMap((row, i) => row.map((v, j) => [j, i, Number(v.toFixed(2))]));
      return {
        ...base,
        grid: { left: 8, right: 16, top: 8, bottom: 56, containLabel: true },
        tooltip: { ...tooltip, trigger: "item", formatter: (p: { value: [number, number, number] }) => `${spec.labels[p.value[1]]} × ${spec.labels[p.value[0]]}: r = ${p.value[2].toFixed(2)}` },
        xAxis: { type: "category", data: spec.labels, ...axis, axisLabel: { ...font, rotate: 30, interval: 0 }, splitLine: { show: false } },
        yAxis: { type: "category", data: spec.labels, inverse: true, ...axis, splitLine: { show: false } },
        visualMap: { min: -1, max: 1, orient: "horizontal", left: "center", bottom: 0, itemWidth: 12, itemHeight: 160, text: ["Together", "Opposite"], textStyle: { color: INK.muted }, inRange: { color: DIVERGING } },
        series: [{ type: "heatmap", data, itemStyle: { borderColor: INK.surface, borderWidth: 2, borderRadius: 4 }, label: { show: spec.labels.length <= 6, color: INK.text, formatter: (p: { value: [number, number, number] }) => p.value[2].toFixed(2) } }],
      };
    }
  }
}

/** Renders a chart spec; redraws on resize and disposes on unmount. A line chart can report clicks on its x axis through `onPick` and mark `picked`. */
export function Chart({
  spec,
  height = 320,
  label,
  onPick,
  picked,
}: {
  spec: Exclude<ChartSpec, { kind: "table" }>;
  height?: number;
  label: string;
  onPick?: (index: number) => void;
  picked?: number | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inst = useRef<echarts.ECharts | null>(null);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let chart: echarts.ECharts | null = null;
    const ro = new ResizeObserver(() => chart?.resize());
    // Draw only once it's on screen, so the entrance animation is actually seen.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || chart) return;
        chart = echarts.init(el, undefined, { renderer: "canvas" });
        chart.setOption(optionsFor(spec, !reduce));
        inst.current = chart;
        if (spec.kind === "line") {
          const zr = chart.getZr();
          zr.on("click", (e: { offsetX: number; offsetY: number }) => {
            const pt = [e.offsetX, e.offsetY];
            if (!pick.current || !chart?.containPixel({ gridIndex: 0 }, pt)) return;
            const got = chart.convertFromPixel({ gridIndex: 0 }, pt) as number | number[];
            const x = Array.isArray(got) ? got[0] : got;
            if (Number.isFinite(x)) pick.current(Math.round(x));
          });
          zr.on("mousemove", (e: { offsetX: number; offsetY: number }) => {
            zr.setCursorStyle(pick.current && chart?.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY]) ? "pointer" : "default");
          });
        }
        ro.observe(el);
        io.disconnect();
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      ro.disconnect();
      chart?.dispose();
      inst.current = null;
    };
  }, [spec]);
  useEffect(() => {
    const chart = inst.current;
    if (!chart || spec.kind !== "line") return;
    const on = picked !== null && picked !== undefined && picked > 0 && picked < spec.x.length;
    const area = on
      ? { silent: true, itemStyle: { color: "rgba(63,214,184,0.12)", borderColor: "rgba(63,214,184,0.5)", borderWidth: 1 }, data: [[{ xAxis: spec.x[picked - 1] }, { xAxis: spec.x[picked] }]] }
      : { data: [] };
    chart.setOption({ series: [{ markArea: area }] });
  }, [picked, spec]);
  return <div ref={ref} role="img" aria-label={label} style={{ height, width: "100%" }} />;
}
