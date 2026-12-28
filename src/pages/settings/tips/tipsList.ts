/* รายการกล่อง ⓘ ของหน้าตั้งค่าหมายเหตุ (BUGS ข้อ 490) เรียงตามหน้า ค้นข้อความ สร้างข้อความไฟล์ทะเบียนตอนบันทึก */
import { TIP_FILES, tipFileText, type TipEntry } from "../../../lib/tips";

export type TipRow = { id: string; file: string; e: TipEntry };

/** ลำดับหน้าตามเมนูซ้ายของโปรแกรม หน้าที่ไม่อยู่ในรายการต่อท้าย */
const ORDER = [
  "ชั้นวาง",
  "ใส่โปสเตอร์",
  "หน้าต่างครอป",
  "เสียงและซับ",
  "แปลงเสียง",
  "ตัวดูซับ",
  "ตัวดูซับรูป",
  "แปลงซับภาพ",
  "หน้าแก้ซับ",
  "OCR",
  "กราฟเสียง",
  "Bitrate",
  "MediaInfo",
  "หน้าดูหนัง",
  "เฟรม",
  "คลังภาพ",
  "ตั้งค่า",
  "ใช้หลายหน้า",
];
const rank = (p: string) => {
  const i = ORDER.indexOf(p);
  return i < 0 ? ORDER.length : i;
};

export function allTips(): TipRow[] {
  const out: TipRow[] = [];
  for (const [file, d] of Object.entries(TIP_FILES)) for (const [id, e] of Object.entries(d)) out.push({ id, file, e });
  return out.sort((a, b) => rank(a.e.page) - rank(b.e.page) || a.e.page.localeCompare(b.e.page, "th"));
}

export const titleOf = (e: TipEntry) => e.title ?? e.sample ?? e.where;

const textOf = (e: TipEntry) =>
  [e.title, e.sample, e.where, e.w, e.p, e.c, e.r, ...(e.o ?? []).flat()].filter(Boolean).join(" ").toLowerCase();
export function filterTips(rows: TipRow[], q: string, page: string): TipRow[] {
  const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(
    (r) =>
      (page === "all" || r.e.page === page) &&
      w.every((x) => textOf(r.e).includes(x) || r.id.toLowerCase().includes(x)),
  );
}

export function groupTips(rows: TipRow[]): { page: string; rows: TipRow[] }[] {
  const m = new Map<string, TipRow[]>();
  for (const r of rows) {
    if (!m.has(r.e.page)) m.set(r.e.page, []);
    m.get(r.e.page)!.push(r);
  }
  return [...m].map(([page, rows]) => ({ page, rows }));
}

/** ตัดช่องว่างที่ไม่ได้ใช้ออกก่อนเก็บ ไม่ให้ไฟล์มีช่องว่างเปล่า */
export function cleanEntry(e: TipEntry): TipEntry {
  const n: TipEntry = { ...e, w: e.w };
  for (const k of ["title", "p", "c", "r"] as const) if (!n[k]?.trim()) delete n[k];
  if (n.o) {
    n.o = n.o.filter((r) => r.some((c) => c.trim()));
    if (!n.o.length) delete n.o;
  }
  // ป้ายตัวแปรเป็นชื่อที่โค้ดเติมค่าให้ ลบป้ายออกจากข้อความได้ แต่รายการชื่อคงไว้ตามโค้ด
  if (!n.vars?.length) delete n.vars;
  return n;
}

/** ข้อความทั้งไฟล์ทะเบียนหลังแทนกล่องนี้ ลำดับรายการเหมือนเดิม */
export function fileTextWith(file: string, id: string, e: TipEntry): string {
  const d = { ...TIP_FILES[file] };
  d[id] = e;
  return tipFileText(d);
}
