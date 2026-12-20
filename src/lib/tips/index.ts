/* ทะเบียนหมายเหตุ (กล่อง ⓘ) ทั้งโปรแกรม (BUGS ข้อ 490 แผน docs/PLAN-2026-12-13-จัดการหมายเหตุ.md)
   พี่กันสั่ง 13 ธ.ค. 2569 "สร้างหน้าตั้งค่าอันนึงหน่อย ที่รวมหน้าหมายเหตุจากทุกจุดในโปรแกรมมาใส่ตรงนี้ เเละถ้าแก้ที่จุดนี้ มันจะไปแก้ในหน้าหมายเหตุจริงๆด้วย"
   ข้อความหมายเหตุทุกกล่องอยู่ในไฟล์ JSON ข้างไฟล์นี้ ไฟล์ละพื้นที่ของโปรแกรม (settings subedit ocr …) ที่เดียว
   หน้าจริงเรียก tip("รหัส") ได้ข้อความจากไฟล์นี้ · หน้าตั้งค่าหัวข้อหมายเหตุอ่านไฟล์เดียวกัน แก้ในโหมดพัฒนาแล้วเขียนกลับไฟล์ JSON ตัวจริง
   ช่องในแต่ละรายการ where อยู่หน้าไหนจุดไหน · title หัวกล่อง (ไม่มีใช้หัวที่หน้าส่งมา) · w o p c r เนื้อกล่อง · vars ป้ายตัวแปร {ชื่อ} ที่หน้าเติมค่าให้ · src ไฟล์โค้ดที่เรียก · uses ไฟล์ที่มีปุ่ม ⓘ ของกล่องนี้
   เพิ่มกล่องใหม่ ใส่รายการในไฟล์ JSON ของพื้นที่นั้น แล้วเรียก tip("รหัส") ห้ามเขียนข้อความกล่อง ⓘ ในโค้ดตรง ๆ (ตัวตรวจ scripts/check-tips.mjs) */
import type { Tip } from "../codecAdv";

/** page หน้าที่มีกล่อง · where จุดบนหน้า · sample หัวกล่องตัวอย่างของกล่องที่หัวเปลี่ยนตามจุดที่เปิด ใช้แค่ในหน้าตั้งค่า
    noAbbr plain wide ค่าหน้าตาของจุดที่ใช้ ให้ตัวอย่างในหน้าตั้งค่าวาดเหมือนกล่องจริง */
export type TipEntry = Tip & { page: string; where: string; sample?: string; noAbbr?: boolean; plain?: boolean; wide?: boolean; vars?: string[]; src?: string; uses?: string[] };
export type TipFile = Record<string, TipEntry>;

const mods = import.meta.glob<TipFile>("./*.json", { eager: true, import: "default" });
/** ไฟล์ทะเบียนทั้งหมด ชื่อไฟล์ (ไม่มีนามสกุล) กับรายการในไฟล์ */
export const TIP_FILES: Record<string, TipFile> = Object.fromEntries(Object.entries(mods).map(([p, m]) => [p.replace(/^\.\/|\.json$/g, ""), m]));
const REG = new Map<string, TipEntry>();
for (const f of Object.values(TIP_FILES)) for (const [id, e] of Object.entries(f)) REG.set(id, e);

/** เนื้อกล่องของรหัสนี้ · รหัสที่ไม่มีในทะเบียนขึ้นรหัสเป็นข้อความให้เห็นว่าหาย ไม่ทำโปรแกรมล้ม */
export function tip(id: string): Tip {
  const e = REG.get(id);
  if (!e) return { id, w: id };
  const t: Tip = { id, w: e.w };
  if (e.title) t.title = e.title;
  if (e.o) t.o = e.o.map((r) => [...r] as [string, string, string, string]);
  if (e.p) t.p = e.p;
  if (e.c) t.c = e.c;
  if (e.r) t.r = e.r;
  if (e.marks) t.marks = e.marks;
  return t;
}

const fill = (s: string, v: Record<string, unknown>) => s.replace(/\{([A-Za-z_]\w*)\}/g, (m, k: string) => (k in v ? String(v[k] ?? "") : m));
/** เติมค่าลงป้ายตัวแปร {ชื่อ} ทุกช่องของกล่อง รวมหัวกล่อง */
export function fillTip(t: Tip, v: Record<string, unknown>): Tip {
  const out: Tip = { ...t, w: fill(t.w, v), vals: v };
  if (t.title) out.title = fill(t.title, v);
  if (t.o) out.o = t.o.map((r) => r.map((c) => fill(c, v)) as [string, string, string, string]);
  if (t.p) out.p = fill(t.p, v);
  if (t.c) out.c = fill(t.c, v);
  if (t.r) out.r = fill(t.r, v);
  return out;
}

/** ไฟล์ทะเบียนที่เก็บรหัสนี้ */
export function tipFileOf(id: string): string | null {
  for (const [f, d] of Object.entries(TIP_FILES)) if (id in d) return f;
  return null;
}

/** ข้อความทั้งไฟล์ทะเบียนแบบเดียวกับที่เก็บในโฟลเดอร์ (ย่อหน้าสองช่อง ขึ้นบรรทัดท้ายไฟล์) */
export const tipFileText = (f: TipFile) => JSON.stringify(f, null, 2) + "\n";

const subs = new Set<() => void>();
const changed = new Set<string>();
let ver = 0;
/** เปลี่ยนรายการในทะเบียนที่โหลดอยู่ หลังเขียนไฟล์สำเร็จ หน้าตั้งค่าเห็นทันที ส่วนกล่องจริงทุกหน้า vite โหลดไฟล์ใหม่ให้ */
export function setTipEntry(file: string, id: string, e: TipEntry) {
  TIP_FILES[file] = { ...TIP_FILES[file], [id]: e };
  REG.set(id, e);
  changed.add(id);
  ver++;
  subs.forEach((f) => f());
}
export const onTipsChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const tipsVersion = () => ver;

/** กล่องที่แก้ในหน้าตั้งค่าหมายเหตุแล้ว อ่านข้อความล่าสุดจากทะเบียนตอนวาด ไม่ต้องรอโหลดหน้าใหม่ · เติมค่าป้ายตัวแปรเดิมให้ · แถวที่โค้ดสร้างเอง (ทะเบียนไม่มี o) คงไว้ */
export function liveTip(t: Tip): Tip {
  if (!t.id || !changed.has(t.id)) return t;
  const base = tip(t.id);
  const out = t.vals ? fillTip(base, t.vals) : base;
  if (!out.o && t.o) out.o = t.o;
  return out;
}
