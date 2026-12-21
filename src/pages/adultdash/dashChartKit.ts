/* ตัวช่วยสร้างกราฟของหน้าแดชบอร์ดนักแสดง แยกจาก dashCharts.ts ตอนไฟล์ยาวเกิน 450 บรรทัด (BUGS ข้อ 946)
   กราฟแท่ง กราฟพื้นที่ ชื่อสองบรรทัด ประโยคสรุป สถิติเฉลี่ย มัธยฐาน SD และขอบแกน · รายการกราฟอยู่ dashCharts.ts */
import type { ChartConfiguration } from "chart.js";
import { nameOf, type DashActress } from "../../lib/actressStats";
import { areaFill, axes, barFill, grow, tip, type C } from "./chartStyle";

export const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/** กลุ่มที่คนมากสุด เป็นประโยคสรุป */
export function peak(labels: string[], groups: DashActress[][], used: number, lead: string): string {
  let best = 0;
  groups.forEach((g, i) => {
    if (g.length > (groups[best]?.length ?? 0)) best = i;
  });
  const n = groups[best]?.length ?? 0;
  return used ? `${lead} ${labels[best] ?? ""} ราว ${Math.round((n / used) * 100)}%` : "";
}

/** กราฟแท่งแนวตั้งหรือแนวนอนตามชุดสไตล์ */
export const bars =
  (labels: (string | string[])[], data: number[], unit: string, horiz = false, rows?: NameRow[]) =>
  (c: C): ChartConfiguration => ({
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          data,
          backgroundColor: barFill(c, data, horiz),
          hoverBackgroundColor: c.accent,
          borderRadius: horiz ? 6 : { topLeft: 7, topRight: 7 },
          borderSkipped: "start",
          maxBarThickness: horiz ? 16 : 34,
          categoryPercentage: 0.78,
          barPercentage: 0.9,
        },
      ],
    },
    options: {
      indexAxis: horiz ? "y" : "x",
      animation: grow,
      layout: { padding: { top: horiz ? 0 : 18, right: horiz ? 34 : 0 } },
      plugins: {
        legend: { display: false },
        tooltip: { ...tip(c), callbacks: { label: (t) => `${t.formattedValue} ${unit}` } },
        valueTag: { on: true, color: c.ink },
        ...(rows ? { nameTicks: { rows, color: c.name, faint: c.faint } } : {}),
      },
      scales: names(axes(c, horiz ? "x" : "y"), horiz),
    },
  });

/** กราฟแนวนอนแสดงชื่อทุกแถว ไม่ข้ามแถวเว้นแถว · ป้ายเดิมซ่อนสีไว้กันที่ ชื่อจริงวาดสองบรรทัดด้วย nameTicks */
export function names<T extends { y: { ticks: object } }>(s: T, horiz: boolean): T {
  return horiz
    ? { ...s, y: { ...s.y, ticks: { ...s.y.ticks, autoSkip: false, color: "rgba(0,0,0,0)", font: { weight: 600 } } } }
    : s;
}

/** แถวชื่อของกราฟแนวนอน ชื่อบน ชื่อญี่ปุ่นล่าง และเลขอันดับที่วาดแยกคอลัมน์ */
export type NameRow = [main: string, sub: string, rank?: number];

/** ชื่อสองบรรทัดของแถว โรมันจิบน ญี่ปุ่นล่าง ไม่มีโรมันจิขึ้นบรรทัดเดียว · เลขอันดับแยกไว้ช่องท้าย ให้วาดเรียงตรงกันเป็นคอลัมน์ (ข้อ 949.1) */
export const twoLine = (a: DashActress, rank?: number): NameRow => {
  const main = nameOf(a);
  return [main, main !== a.kanji ? a.kanji : "", rank];
};

/** ป้ายซ่อนของแกนชื่อ กันที่ให้ทั้งเลขอันดับและชื่อ */
export const rankLabel = (a: DashActress, rank: number) => `${rank}  ${nameOf(a)}`;

/** กราฟพื้นที่เส้นโค้ง ใช้กับการกระจายที่ต่อเนื่อง เช่น ส่วนสูง อายุ */
export const area =
  (labels: string[], data: number[], unit: string, line?: Marks) =>
  (c: C): ChartConfiguration => ({
    type: "line",
    data: {
      labels,
      datasets: [
        {
          data,
          fill: "origin",
          backgroundColor: areaFill(c),
          borderColor: c.accent,
          borderWidth: 2.5,
          tension: 0.42,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointHoverBackgroundColor: c.accent,
          pointHoverBorderColor: "#fff",
          pointHoverBorderWidth: 2,
        },
      ],
    },
    options: {
      animation: { duration: 1100, easing: "easeOutQuart" },
      interaction: { mode: "index", intersect: false },
      // เว้นบนให้คำเฉลี่ยกับมัธยฐาน
      layout: { padding: { top: line ? 30 : 18 } },
      plugins: {
        legend: { display: false },
        tooltip: { ...tip(c), callbacks: { label: (t) => `${t.formattedValue} ${unit}` } },
        ...(line ? { meanLine: { ...line, color: c.accent } } : {}),
      },
      scales: axes(c, "y"),
    },
  });

export type Marks = { at: number; median: number; text: string; medianText: string };

/** ค่าเฉลี่ย มัธยฐาน ส่วนเบี่ยงเบนมาตรฐาน (SD ของกลุ่มตัวอย่าง หารด้วย n − 1) */
export function stats(v: number[]): { mean: number; median: number; sd: number } {
  if (!v.length) return { mean: 0, median: 0, sd: 0 };
  const m = mean(v);
  const s = [...v].sort((a, b) => a - b);
  const h = Math.floor(s.length / 2);
  const median = s.length % 2 ? (s[h] ?? 0) : ((s[h - 1] ?? 0) + (s[h] ?? 0)) / 2;
  const sd = v.length > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)) : 0;
  return { mean: m, median, sd };
}

/** เส้นเฉลี่ยกับเส้นมัธยฐานเป็นเลขกลุ่มแบบมีทศนิยม พร้อมคำกำกับ (BUGS ข้อ 946 พี่กัน "กราฟที่มีเเลี่ย ขอมัธยฐานด้วย พร้อม SD") */
export function marks(labels: string[], step: number, st: { mean: number; median: number; sd: number }): Marks {
  return {
    at: meanAt(labels, step, st.mean),
    median: meanAt(labels, step, st.median),
    text: `เฉลี่ย ${st.mean.toFixed(1)}`,
    medianText: `มัธยฐาน ${st.median.toFixed(1)}`,
  };
}

/** ป้ายมุมบนขวา ตัวอย่างเส้นนำหน้าตัวเลข */
export function statLegend(st: { mean: number; median: number; sd: number }, unit: string): [string, string][] {
  const f = (v: number) => v.toFixed(1);
  return [
    ["ln-mean", `เฉลี่ย ${f(st.mean)} ${unit}`],
    ["ln-median", `มัธยฐาน ${f(st.median)} ${unit}`],
  ];
}

/** เลขกลุ่มแบบมีทศนิยมของค่าเฉลี่ย ใช้วางเส้นประ */
export function meanAt(labels: string[], step: number, value: number): number {
  const first = Number.parseFloat(labels[0] ?? "");
  return Number.isFinite(first) ? (value - first) / step - 0.5 : 0;
}

/** ขอบแกนจากค่าต่ำสุดสูงสุดจริง เผื่อหนึ่งช่วงแล้วปัดลงเลขกลมตามระยะขีด */
export function edge(v: number[], step = 2): { min?: number; max?: number } {
  const ok = v.filter((x) => x > 0);
  if (!ok.length) return {};
  return { min: Math.floor((Math.min(...ok) - 1) / step) * step, max: Math.ceil((Math.max(...ok) + 1) / step) * step };
}

/** สีไล่จากแอมเบอร์ (น้อย) ถึงแดง (มาก) ตามรากที่สองของสัดส่วน ใช้กับจุดของกราฟส่วนสูงกับรอบอก */
export function amberRed(v: number, max: number, a: number): string {
  const t = Math.sqrt(Math.max(0, Math.min(1, (v - 1) / Math.max(1, max - 1))));
  // แอมเบอร์ 245 158 11 · แดง 220 38 38
  const mix = (p: number, q: number) => Math.round(p + (q - p) * t);
  return `rgba(${mix(245, 220)}, ${mix(158, 38)}, ${mix(11, 38)}, ${a})`;
}
