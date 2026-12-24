/* ที่จำของหน้าข้อมูลไฟล์ ต่อไฟล์ (BUGS ข้อ 359.5 รายงานข้อ 346.3 ข้อ 5)
   เดิมเลือกไฟล์อื่นแล้วกลับมาไฟล์เดิม หน้าถูกสร้างใหม่ MediaInfo อ่านใหม่ โครงสร้าง MKV อ่านใหม่ และค่า hash ที่คำนวณไว้หาย
   ไฟล์ 50 GB ต้องคำนวณ SHA-256 ใหม่หลายนาที
   ตอนนี้จำข้อความ MediaInfo โครงสร้าง MKV กับหมวดที่กางไว้ ค่า hash พร้อมแบบที่ติ๊ก ค่าที่วางเทียบ ผูกกับขนาดและเวลาแก้ไฟล์ (subdoc_stamp ไม่อ่านไฟล์)
   ไฟล์ถูกแก้หรือถูกแทนที่ ขนาดหรือเวลาแก้ไม่ตรง ทิ้งของเดิมทั้งชุด ไม่แสดงค่า hash ของไฟล์ก่อนแก้ · เช็กไม่ได้ก็ไม่ใช้ของที่จำ
   จำได้ 12 ไฟล์ ทิ้งไฟล์ที่ดูนานสุดก่อน */
import { subDocApi, type Hashes, type MiSection, type MkvNode } from "../../lib/api/index";
import type { Light } from "../../lib/api/dynamic";

export type MiKeep = {
  stamp: string;
  info?: { text: string; sections: MiSection[] };
  tree?: MkvNode;
  open?: string[];
  hash?: { h: Hashes; at: number; algos: string[]; stored: string | null };
  paste?: string;
  /** ความสว่างรายฉาก อ่านทั้งไฟล์แล้วเท่านั้น (LightCard.tsx) */
  light?: Light;
};
const keep = new Map<string, MiKeep>();
const MAX = 12;
const keyOf = (path: string) => path.toLowerCase();

/** ขนาดกับเวลาแก้ไฟล์เป็นข้อความเดียว · ไฟล์หายหรือเช็กไม่ได้คืนข้อความว่าง */
export async function miStamp(path: string): Promise<string> {
  try {
    const [s, m] = await subDocApi.stamp(path);
    return s || m ? `${s}|${m}` : "";
  } catch {
    return "";
  }
}
/** ของที่จำไว้ ยังไม่ได้เช็กกับไฟล์ ใช้วาดครั้งแรกให้ไม่ขึ้นโครงจาง แล้วเรียก miCheck ตาม */
export function miPeek(path: string): MiKeep | undefined {
  return keep.get(keyOf(path));
}
/** เช็กว่าไฟล์ยังเหมือนตอนจำ เหมือนคืนชุดที่จำ ไม่เหมือนทิ้งแล้วเริ่มชุดใหม่ตามไฟล์ตอนนี้ */
export async function miCheck(path: string): Promise<MiKeep | undefined> {
  const stamp = await miStamp(path),
    k = keyOf(path),
    got = keep.get(k);
  if (!stamp) {
    keep.delete(k);
    return undefined;
  }
  if (got && got.stamp === stamp) {
    keep.delete(k);
    keep.set(k, got);
    return got;
  }
  const fresh: MiKeep = { stamp };
  keep.set(k, fresh);
  trim();
  return fresh.info || fresh.hash ? fresh : undefined;
}
/** เติมของลงชุดของไฟล์นี้ · stamp ให้มาเมื่อรู้ว่าเป็นของไฟล์รุ่นไหน (ค่า hash เช็กหลังคำนวณเสร็จ) ไม่ตรงกับชุดที่มี เริ่มชุดใหม่ */
export function miPut(path: string, patch: Partial<Omit<MiKeep, "stamp">>, stamp?: string) {
  const k = keyOf(path);
  let got = keep.get(k);
  if (stamp !== undefined) {
    if (!stamp) return;
    if (!got || got.stamp !== stamp) got = { stamp };
  }
  if (!got) return;
  keep.delete(k);
  keep.set(k, { ...got, ...patch });
  trim();
}
function trim() {
  while (keep.size > MAX) {
    const o = keep.keys().next().value;
    if (o === undefined) break;
    keep.delete(o);
  }
}
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __miKeep: () => [...keep.entries()].map(([k, v]) => ({ k, info: !!v.info, tree: !!v.tree, hash: !!v.hash })),
  });
