/* คำนวณของกราฟบรรทัดโค้ด ฟังก์ชันล้วน ชั้นของกราฟ หมุดรุ่น และป้ายวันที่ (แยกจาก LineChart.tsx BUGS ข้อ 726) */
import { cntOf, niceTicks, thDate, type Filter } from "./lineCalc";
import { KIND_NAMES, groupColor, kindColor, shownVer, type Group, type Point } from "./lineData";
import { HOT_VERS } from "./lineMarks";
import type { Stack } from "./useLineFilter";
import { COMMIT_GAP_PX, type LineZoom } from "./useLineZoom";

/* ระยะขอบรอบพื้นที่กราฟ · แถบซูมแนวตั้งอยู่ในระยะขอบขวาของการ์ด ไม่ดันกราฟ ขอบขวาคง 14 (BUGS ข้อ 214.6) */
export const ML = 58;
export const MR = 14;
export const MT = 38;
const MB = 28;

/** ค่าของแต่ละจุด · null คือจุดนั้นยังไม่มีค่า เช่น บรรทัดต่อไฟล์ตอนยังไม่มีไฟล์ */
export type Series = { key: string; name: string; color: string; vals: (number | null)[] };
export type Pt = { d: string; v: string | null; vm: 0 | 1; s: string; now?: boolean; h?: string };
/** area พื้นที่ซ้อน ยอดบนสุดคือผลรวม · line เส้นแยกกัน ใช้กับค่าที่เอามาบวกกันไม่ได้ เช่น บรรทัดต่อไฟล์ (BUGS ข้อ 1178) */
export type Shape = "area" | "line";
/** ชั้นที่หนาไม่ถึงเท่านี้ (จุดบนจอ) ไม่ขีดเส้นขอบคั่น เส้นขอบกลบสีของชั้นจนมองไม่เห็น (BUGS ข้อ 1179) */
const SEAM_MIN = 4;

/** ชั้นของกราฟ แยกตามกลุ่มหรือตามชนิดบรรทัด */
export function seriesOf(
  pts: { n: Point["n"] }[],
  groups: Group[],
  filter: Filter,
  stack: Stack,
  dark: boolean,
): Series[] {
  if (stack === "group")
    return groups
      .filter((g) => filter.groups.includes(g.id))
      .map((g) => ({
        key: g.id,
        name: g.name,
        color: groupColor(g.id, dark),
        vals: pts.map((p) => cntOf(p.n[g.id], filter)),
      }));
  return ([0, 1, 2] as const)
    .filter((k) => filter.kinds[k])
    .map((k) => ({
      key: "k" + k,
      name: KIND_NAMES[k],
      color: kindColor(k, dark),
      vals: pts.map((p) => filter.groups.reduce((s, g) => s + (p.n[g]?.[k] ?? 0), 0)),
    }));
}

/** ความสูงที่ปักดาว ขอบบนของชั้นตัวโปรแกรม (ซ้อนตามกลุ่ม ชั้นตัวโปรแกรมอยู่ล่างสุด) ซ้อนตามชนิดหรือไม่ได้เลือกกลุ่มตัวโปรแกรม ปักที่ยอดรวม */
export function programTop(series: Series[], app: string[], i: number): number {
  const sum = (l: Series[]) => l.reduce((t, x) => t + (x.vals[i] ?? 0), 0);
  return sum(series.filter((x) => app.includes(x.key))) || sum(series);
}

/** เส้นที่ขาดตรงจุดที่ไม่มีค่า */
function linePath(vals: (number | null)[], X: (i: number) => number, Y: (v: number) => number): string {
  let d = "",
    on = false;
  vals.forEach((v, i) => {
    if (v != null) d += `${on ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
    on = v != null;
  });
  return d;
}

type Frame = {
  pts: Pt[];
  series: Series[];
  total: (number | null)[];
  shape: Shape;
  z: LineZoom;
  w: number;
  H: number;
};

/** ตำแหน่งของทุกอย่างที่วาดในกราฟ ตามช่วงที่ซูมอยู่ */
export function layoutChart({ pts, series, total, shape, z, w, H }: Frame) {
  const N = pts.length;
  const pw = w - ML - MR;
  const ph = H - MT - MB;
  // ยืดแนวตั้ง 1 เท่าคือยอดสูงสุดชนขอบพอดี ยืดแล้วส่วนที่สูงเกินถูกตัด (BUGS ข้อ 214.4) ค่าอยู่ใน useLineZoom
  const { vz, vy, a, b, span } = z;
  const tops = (shape === "line" ? [total, ...series.map((s) => s.vals)] : [total]).flat();
  const peak = tops.reduce<number>((m, v) => Math.max(m, v ?? 0), 1),
    marksUp = niceTicks(peak / vz),
    top = marksUp.at(-1) || 1,
    step = marksUp[1] ?? top;
  // ยืดแล้วเลื่อนขึ้นลงได้ ตั้งแต่ฐานจนถึงขอบบนของกราฟตอนไม่ยืด (BUGS ข้อ 1308)
  const low = Math.max(0, Math.min(vy * peak, (niceTicks(peak).at(-1) || 1) - top));
  const ticks: number[] = [];
  // ปัดขึ้นแล้วได้ลบศูนย์ ป้ายแกนจะขึ้นว่า -0
  for (let k = Math.max(0, Math.ceil(low / step - 1e-9)); k * step <= low + top * 1.000001; k++) ticks.push(k * step);
  const X = (i: number) => ML + (N <= 1 ? pw / 2 : ((i - a) / (span || 1)) * pw);
  const Y = (v: number) => MT + ph - ((v - low) / top) * ph;
  const seen = (v: number) => v >= low && v <= low + top;
  const inView = (i: number) => i >= a - 0.001 && i <= b + 0.001;
  // เส้น commit ย่อยขึ้นเมื่อซูมจน commit ห่างกันอย่างน้อย COMMIT_GAP_PX จุด (BUGS ข้อ 214)
  const showCommits = N > 1 && pw / (span || 1) >= COMMIT_GAP_PX;

  // พื้นที่ซ้อนจากล่างขึ้นบน ชั้นแรกอยู่ล่างสุด · วาดทุกจุด ตัดด้วย clipPath เหลือช่วงที่ดู
  const cum = pts.map(() => 0);
  const thick = series.map((s) => (Math.max(0, ...s.vals.map((v, i) => (inView(i) ? (v ?? 0) : 0))) / top) * ph);
  const areas = series.map((s, k) => {
    if (shape === "line") return { s, d: "", edge: linePath(s.vals, X, Y), seam: false };
    // เส้นขอบบนของชั้นคั่นกับชั้นถัดขึ้นไป ขีดเมื่อหนาพอทั้งสองชั้น
    const seam = thick[k] >= SEAM_MIN && (thick[k + 1] ?? SEAM_MIN) >= SEAM_MIN;
    const lo = cum.slice();
    s.vals.forEach((v, i) => {
      cum[i] += v ?? 0;
    });
    const up = pts.map((_, i) => `${X(i).toFixed(1)},${Y(cum[i]).toFixed(1)}`);
    const down = pts.map((_, i) => `${X(i).toFixed(1)},${Y(lo[i]).toFixed(1)}`).reverse();
    return { s, d: `M${up.join("L")}L${down.join("L")}Z`, edge: `M${up.join("L")}`, seam };
  });

  // ซูมจนช่วงที่เห็นไม่เกิน 2 วัน ป้ายบอกเวลาด้วย และไม่ตัดป้ายวันเดียวกันทิ้ง (BUGS ข้อ 214.8 พี่กันว่า "ถ้าซูมเยอะๆ กราฟนอนใส่เวลาได้นะ")
  const dA = pts[Math.max(0, Math.ceil(a - 0.001))]?.d ?? "";
  const dB = pts[Math.min(N - 1, Math.floor(b + 0.001))]?.d ?? "";
  // เห็นไม่เกิน 40 commit ก็บอกเวลา (ช่วงที่มีจุดตอนนี้ วันห่างได้หลายวันทั้งที่ซูมลึก)
  const withTime = N > 0 && (span <= 40 || (Date.parse(dB.slice(0, 10)) - Date.parse(dA.slice(0, 10))) / 86400000 <= 2);
  const axisLab = (i: number) =>
    pts[i].now ? "ตอนนี้" : withTime ? `${thDate(pts[i].d)} ${pts[i].d.slice(11, 16)}` : thDate(pts[i].d);
  // หมุดรุ่นในช่วงที่ดู ป้ายสองแถวสลับกัน ป้ายที่ชิดป้ายก่อนหน้าในแถวเดียวกันเกินไปไม่เขียน (ชี้ที่กราฟยังเห็นเลขรุ่น)
  const rowEnd = [-1e9, -1e9];
  // รุ่นเด่นจองแถวบนก่อนเสมอ ป้ายรุ่นอื่นที่ทับช่วงนั้นในแถวบนย้ายลงแถวล่างหรือไม่เขียน (BUGS ข้อ 481)
  const lab = (p: Pt) => (withTime ? `${shownVer(p.v)} ${p.d.slice(11, 16)}` : shownVer(p.v));
  const hotSpan = pts
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => p.vm && inView(i) && HOT_VERS.includes(shownVer(p.v)))
    .map(({ p, i }) => {
      const hw = (lab(p).length * 6.4 + 6) / 2 + 4;
      return [X(i) - hw, X(i) + hw];
    });
  const marks = pts
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => p.vm && inView(i))
    .map(({ p, i }) => {
      // ซูมจนบอกเวลา เลขรุ่นมีเวลาต่อท้าย (BUGS ข้อ 214.9)
      const x = X(i);
      const label = lab(p);
      const wid = label.length * 6.4 + 6;
      const hot = HOT_VERS.includes(shownVer(p.v));
      const clash = (l: number, r: number) => hotSpan.some(([a0, b0]) => l < b0 && r > a0);
      const free = (k: 0 | 1) => x - wid / 2 > rowEnd[k] + 4;
      const row = hot || (free(0) && !clash(x - wid / 2, x + wid / 2)) ? 0 : free(1) ? 1 : -1;
      if (row >= 0) rowEnd[row] = Math.max(rowEnd[row], x + wid / 2);
      // เลขรุ่นที่ชิดขอบขยับเข้าให้อยู่ในกราฟทั้งตัว ไม่ถูกตัด (BUGS ข้อ 214.5)
      return { x, label, ver: shownVer(p.v), row, hot, tx: Math.max(ML + wid / 2, Math.min(w - 2 - wid / 2, x)) };
    });
  // ป้ายวันที่ใต้แกน ราวห้าตำแหน่งเว้นเท่ากันในช่วงที่ดู ไม่ซ้ำวันกัน
  // ตอนบอกเวลา ป้ายแรกกับป้ายที่ขึ้นวันใหม่มีวันที่ ป้ายอื่นมีแค่เวลา ไม่ใส่วันที่ซ้ำทุกป้าย (BUGS ข้อ 214.9)
  const sameDay = (i: number, j: number) => !pts[j].now && pts[j].d.slice(0, 10) === pts[i].d.slice(0, 10);
  /** prev จุดก่อนหน้าที่มีป้าย */
  const shortLab = (i: number, prev: number | undefined) => {
    if (!withTime || pts[i].now) return axisLab(i);
    return prev !== undefined && sameDay(i, prev) ? pts[i].d.slice(11, 16) : axisLab(i);
  };
  const dateIdx: number[] = [];
  if (withTime) {
    // ตอนบอกเวลา ไล่ทุก commit ในช่วงที่เห็น วางป้ายทุกจุดที่ไม่ทับป้ายก่อนหน้า ซูมลึกพอทุก commit มีเวลาของตัวเอง (BUGS ข้อ 214.10 พี่กันทัก "12.06 เวลาไม่ขึ้น")
    let lastR = -1e9;
    for (let i = Math.max(0, Math.ceil(a - 0.001)); i <= Math.min(N - 1, Math.floor(b + 0.001)); i++) {
      const half = (shortLab(i, dateIdx[dateIdx.length - 1]).length * 6.6 + 8) / 2;
      const x = X(i);
      if (x - half >= lastR) {
        dateIdx.push(i);
        lastR = x + half;
      }
    }
  } else {
    for (let k = 0; k < 6 && N > 0; k++) {
      const i = Math.round(a + (k / 5) * span);
      const lab = axisLab(i);
      if (!dateIdx.some((j) => axisLab(j) === lab)) dateIdx.push(i);
    }
  }
  // ตอนบอกเวลา ป้ายอยู่กลางเส้นของตัวเอง ชิดขอบขยับเข้าให้อยู่ในกราฟทั้งตัว (BUGS ข้อ 214.10)
  const dates = dateIdx.map((i, k) => {
    const text = shortLab(i, dateIdx[k - 1]);
    const half = (text.length * 6.6 + 8) / 2;
    if (withTime)
      return { i, text, x: Math.max(ML + half - 4, Math.min(w - MR - half + 4, X(i))), anchor: "middle" as const };
    const anchor = k === 0 ? ("start" as const) : k === dateIdx.length - 1 ? ("end" as const) : ("middle" as const);
    return { i, text, x: X(i), anchor };
  });
  const totalLine = shape === "line" ? linePath(total, X, Y) : "";
  return { N, pw, ph, peak, top, low, ticks, X, Y, seen, inView, showCommits, areas, totalLine, marks, dates };
}
export type ChartLayout = ReturnType<typeof layoutChart>;
