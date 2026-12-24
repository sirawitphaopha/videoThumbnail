/* คำนวณของหน้าจำนวนไฟล์ ฟังก์ชันล้วน ไม่เกี่ยวหน้าจอ (BUGS ข้อ 1178)
   ข้อมูลมาจากตัวนับเดียวกับหน้าบรรทัดโค้ด ช่อง f ของแต่ละ commit เก็บเฉพาะชนิดที่เปลี่ยน คลี่เป็นยอดเต็มที่นี่ */
import type { FileDelta, LineStats } from "../lineData";
import { fmt } from "../lineCalc";
import type { Series } from "../lineChartCalc";
import { KINDS, extName, kindInk, kindOf, type RoleId, type View } from "./fileKinds";

/** [ไฟล์, ไบต์, บรรทัด] */
export type FCnt = [number, number, number];
type FileClass = { role: RoleId; ext: string; live: boolean };
/** pts ยอดของแต่ละชนิด เรียงตาม commit จุดสุดท้ายคือตอนนี้ */
export type FileStats = { cls: FileClass[]; pts: (FCnt | undefined)[][]; long: [number, [number, string][]][] };

export type Preset = "all" | "code" | "live";
export type Metric = "files" | "size" | "ratio";
/** off ชนิดที่เอาติ๊กออกของแต่ละมุม */
export type FileFilter = { preset: Preset; view: View; metric: Metric; off: Record<View, string[]> };

const CODE_ROLES = new Set<RoleId>(["ui", "style", "rust", "test", "check", "tool", "care", "gen", "media", "trial"]);
const ZERO: FCnt = [0, 0, 0];

export function fileStats(st: LineStats): FileStats | null {
  if (!st.cls || !st.now?.f) return null;
  const cls = st.cls.map((k) => {
    const [role, ext, live] = k.split("|");
    return { role: role as RoleId, ext, live: live === "1" };
  });
  let cur: (FCnt | undefined)[] = [];
  const step = (d: FileDelta[] = []) => {
    if (d.length) cur = cur.slice();
    for (const [i, files, bytes, lines] of d) cur[i] = files ? [files, bytes, lines] : undefined;
    return cur;
  };
  const pts = st.points.map((p) => step(p.f));
  pts.push(step(st.now.f));
  return { cls, pts, long: st.long ?? [] };
}

const inPreset = (c: FileClass, p: Preset) => (p === "all" ? true : p === "code" ? CODE_ROLES.has(c.role) : c.live);

/** แถวในรายการที่ชนิดนี้อยู่ · มุมนามสกุลแยกครบทุกตัว ไม่รวมเป็น อื่น ๆ แบบในกราฟ */
const rowOf = (c: FileClass, view: View) => (view === "ext" ? c.ext : kindOf(c, view));

/** ลำดับของชนิดที่ผ่านตัวกรอง · บรรทัดต่อไฟล์คิดเฉพาะโค้ด รูปกับเอกสารเอามาหารแล้วเลขเพี้ยน */
export function picked(fs: FileStats, f: FileFilter, metric: Metric = f.metric): number[] {
  return fs.cls.flatMap((c, i) =>
    inPreset(c, f.preset) && !f.off[f.view].includes(rowOf(c, f.view)) && (metric !== "ratio" || CODE_ROLES.has(c.role))
      ? [i]
      : [],
  );
}

export function sumAt(fs: FileStats, at: number, ids: number[]): FCnt {
  const r: FCnt = [0, 0, 0];
  for (const i of ids) {
    const c = fs.pts[at]?.[i] ?? ZERO;
    r[0] += c[0];
    r[1] += c[1];
    r[2] += c[2];
  }
  return r;
}

export const MB = 1048576;
/** ค่าที่วาดในกราฟ · บรรทัดต่อไฟล์ตอนยังไม่มีไฟล์ไม่มีค่า */
export const valueOf = (c: FCnt, m: Metric): number | null =>
  m === "files" ? c[0] : m === "size" ? c[1] / MB : c[0] ? c[2] / c[0] : null;

export const fmtSize = (b: number) =>
  b >= MB
    ? `${(b / MB).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`
    : `${fmt(Math.ceil(b / 1024))} KB`;
/** ขนาดที่เพิ่มหรือลด มีเครื่องหมายเสมอ */
export const signedSize = (b: number) => (b > 0 ? `+${fmtSize(b)}` : b < 0 ? `−${fmtSize(-b)}` : "0");
export const fmtMetric = (v: number | null, m: Metric) =>
  v == null ? "–" : m === "size" ? fmtSize(v * MB) : fmt(Math.round(v));

/** ชิ้นของมุมที่ดู พร้อมลำดับชนิดในชิ้น · เฉพาะชิ้นที่เคยมีไฟล์ */
export function groupsOf(fs: FileStats, ids: number[], view: View) {
  return KINDS[view]
    .map((k) => ({ ...k, ids: ids.filter((i) => kindOf(fs.cls[i], view) === k.id) }))
    .filter((g) => g.ids.length);
}

export function fileSeries(
  fs: FileStats,
  f: FileFilter,
  dark: boolean,
): { series: Series[]; total: (number | null)[] } {
  const ids = picked(fs, f);
  const at = (list: number[]) => fs.pts.map((_, p) => valueOf(sumAt(fs, p, list), f.metric));
  return {
    series: groupsOf(fs, ids, f.view).map((g) => ({
      key: g.id,
      name: g.name,
      color: kindInk(f.view, g.id, dark),
      vals: at(g.ids),
    })),
    total: at(ids),
  };
}

/** แถวในรายการชนิด ขึ้นทุกชนิดในชุดที่เลือก รวมที่เอาออกจากกราฟ · chart ชิ้นในกราฟ · was ยอดตอนรุ่นล่าสุด */
export type KindRow = {
  id: string;
  name: string;
  color: string;
  chart: string;
  now: FCnt;
  was: FCnt;
  /** อยู่ในกราฟของค่าที่ดูอยู่ไหม กราฟบรรทัดต่อไฟล์มีเฉพาะโค้ด */ plotted: boolean;
  /** บรรทัดต่อไฟล์ หารด้วยเฉพาะไฟล์ที่นับบรรทัดได้ ชนิดเดียวมีทั้งสองแบบปนกันได้ เช่น .json */ ratio: number | null;
};
export function kindRows(fs: FileStats, f: FileFilter, base: number, dark: boolean): KindRow[] {
  const last = fs.pts.length - 1,
    ids = picked(fs, { ...f, off: { role: [], lang: [], ext: [] } }, "files");
  const byRow = new Map<string, number[]>();
  for (const i of ids) {
    const id = rowOf(fs.cls[i], f.view);
    byRow.set(id, [...(byRow.get(id) ?? []), i]);
  }
  return [...byRow]
    .map(([id, list]) => {
      const chart = kindOf(fs.cls[list[0]], f.view),
        counted = list.filter((i) => fs.pts[last][i]?.[2]);
      return {
        id,
        name: f.view === "ext" ? extName(id) : (KINDS[f.view].find((k) => k.id === id)?.name ?? id),
        color: kindInk(f.view, chart, dark),
        chart,
        now: sumAt(fs, last, list),
        was: sumAt(fs, base, list),
        plotted: f.metric !== "ratio" || list.some((i) => CODE_ROLES.has(fs.cls[i].role)),
        ratio: valueOf(sumAt(fs, last, counted), "ratio"),
      };
    })
    .filter((r) => r.now[0])
    .sort((a, b) => b.now[0] - a.now[0]);
}

/** ไฟล์โค้ดที่ยาวที่สุดตามตัวกรอง */
export function longest(fs: FileStats, f: FileFilter, n = 10) {
  const ids = new Set(picked(fs, f, "ratio"));
  return fs.long
    .filter(([i]) => ids.has(i))
    .flatMap(([i, list]) => list.map(([lines, path]) => ({ lines, path, role: fs.cls[i].role })))
    .sort((a, b) => b.lines - a.lines)
    .slice(0, n);
}
