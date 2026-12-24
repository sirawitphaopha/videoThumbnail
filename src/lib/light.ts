/* แกนกับเส้นของกราฟความสว่างรายฉาก (แผน encode ชั้น 5.2) · ฟังก์ชันล้วน
   แกนตั้งใช้มาตรา PQ (SMPTE ST 2084) แบบเครื่องมือของวงการ ระยะบนแกนใกล้กับที่ตาเห็น ฉากมืดกับฉากสว่างอ่านได้ทั้งคู่ */
import type { LightCurve, LightPoint } from "./api/dynamic";

const M1 = 2610 / 16384,
  M2 = (2523 / 4096) * 128,
  C1 = 3424 / 4096,
  C2 = (2413 / 4096) * 32,
  C3 = (2392 / 4096) * 32;
/** ความสว่าง nits เป็นตำแหน่งบนมาตรา PQ 0 ถึง 1 */
export function pq(nits: number): number {
  const y = Math.max(0, Math.min(1, nits / 10000)) ** M1;
  return ((C1 + C2 * y) / (1 + C3 * y)) ** M2;
}

/** ขอบบนของกราฟ พอดีกับความสว่างสุดของเรื่อง */
const TOPS = [100, 200, 400, 1000, 2000, 4000, 10000];
const TICKS = [1, 10, 50, 100, 200, 400, 1000, 2000, 4000, 10000];
/** เส้นบอกระดับห่างกันไม่ต่ำกว่าเท่านี้ของความสูง ตัวเลขจะได้ไม่ทับกัน */
const APART = 0.13;

export type Axis = { top: number; ticks: number[]; y: (nits: number) => number };
/** y คือระยะจากขอบบน 0 ถึง 1 */
export function axisOf(peak: number): Axis {
  const top = TOPS.find((t) => peak <= t) ?? 10000,
    y = (nits: number) => 1 - Math.min(1, pq(nits) / pq(top)),
    ticks: number[] = [];
  for (const t of TICKS.filter((x) => x <= top).reverse()) {
    if (!ticks.length || y(t) - y(ticks.at(-1)!) >= APART) ticks.push(t);
  }
  return { top, ticks, y };
}

/** เส้นขั้นบันได ฉากหนึ่งค่าเดียวจนถึงฉากถัดไป */
export function stepPath(points: LightPoint[], pick: "max" | "avg", axis: Axis, seconds: number, W: number, H: number) {
  const x = (at: number) => ((Math.min(at, seconds) / (seconds || 1)) * W).toFixed(1);
  let d = "";
  for (const p of points) {
    const y = (axis.y(p[pick]) * H).toFixed(1);
    d += d ? `H${x(p.at)}V${y}` : `M${x(p.at)} ${y}`;
  }
  return d && `${d}H${W}`;
}

/** จุดของเวลานี้ */
export function sceneAt(points: LightPoint[], at: number): LightPoint | null {
  let from = 0,
    to = points.length - 1;
  while (from < to) {
    const mid = Math.ceil((from + to) / 2);
    if (points[mid]!.at <= at) from = mid;
    else to = mid - 1;
  }
  return points[from] ?? null;
}

/** ต่ำกว่า 10 มีทศนิยม ฉากมืดต่างกันแค่เศษ */
export const nitsText = (v: number) =>
  `${v >= 10 ? Math.round(v).toLocaleString("en-US") : v.toFixed(v >= 0.1 || v === 0 ? 1 : 3)} nits`;
export const curveName = (c: LightCurve) => (c.kind === "dv" ? "Dolby Vision" : "HDR10+");

/** MediaInfo บอกว่าไฟล์นี้มีข้อมูลรายฉากไหม */
export const hasLight = (rows: [string, string][]) =>
  rows.some(([k, v]) => k === "HDR format" && /Dolby Vision|2094/.test(v));
