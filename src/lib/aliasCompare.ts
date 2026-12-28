/* เทียบชื่ออื่นของนักแสดงระหว่าง minnano-av กับ JavLibrary (BUGS ข้อ 584.229 พี่กัน "ก็ต้องเทียบสิ")
   ชื่ออื่นในข้อมูลเรื่องมาจาก JavLibrary เว็บเดียว (fetch_javlibrary.rs เว็บอื่นส่งรายการว่าง) · ชื่อที่ตั้งเองมาจากตารางชื่ออื่นในค่าตั้ง
   เทียบแบบหลวม ไม่สนลำดับคำ ไม่สนเสียงยาวกับตัวพิมพ์ Haneda Mari กับ Mari Haneda เป็นชื่อเดียวกัน · ชื่อญี่ปุ่นเทียบตรงตัว */
import type { ActressProfile } from "./api/jav";
import { looseRomaji } from "./kana";

export type AliasSrc = "minnano" | "javlibrary" | "manual";
export type AliasItem = { main: string; label: string; note: string; src: AliasSrc[] };

/** กุญแจเทียบชื่อ อักษรโรมันยุบเสียงยาวทีละคำแล้วเรียงคำ ชื่อญี่ปุ่นตัดวรรค */
export function aliasKey(s: string): string {
  const t = s.trim();
  if (!t) return "";
  // oxlint-disable-next-line no-control-regex -- ช่วงอักษรละตินทั้งหมดเริ่มที่รหัส 0
  if (!/^[\x00-\x7F\u00C0-\u024F\s]+$/.test(t)) return t.replace(/\s+/g, "");
  return t.split(/\s+/).map(looseRomaji).filter(Boolean).sort().join(" ");
}

/** รายการชื่อที่ตั้งเป็นชื่อหลักได้ พร้อมที่มาของแต่ละชื่อ · ไม่รวมชื่อหลักตอนนี้ · ชื่อที่สองเว็บมีตรงกันรวมเป็นแถวเดียวสองที่มา */
export function aliasCandidates(p: {
  name: string;
  prof: ActressProfile | null;
  javlibrary: string[];
  manual: string[];
}): AliasItem[] {
  const out: AliasItem[] = [];
  const at = new Map<string, AliasItem>();
  const self = aliasKey(p.name);
  const add = (main: string, label: string, note: string, src: AliasSrc) => {
    const k = aliasKey(main);
    if (!k || k === self) return;
    const had = at.get(k);
    if (had) {
      if (!had.src.includes(src)) had.src.push(src);
      if (!had.note && note) had.note = note;
      return;
    }
    const it: AliasItem = { main: main.trim(), label, note, src: [src] };
    at.set(k, it);
    out.push(it);
  };
  const pf = p.prof;
  if (pf?.roman) add(pf.roman, `${pf.kanji} (${pf.roman})`, "ชื่อบนเว็บ", "minnano");
  for (const a of pf?.aliasNotes ?? [])
    add(a.roman || a.name, a.roman ? `${a.name} (${a.roman})` : a.name, a.note, "minnano");
  // ประวัติเก่าไม่มี aliasNotes ใช้ช่อง aliases แบบ ชื่อญี่ปุ่น (โรมัน)
  if (!pf?.aliasNotes?.length)
    for (const a of pf?.aliases ?? []) {
      const m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(a);
      add(m ? m[2] : a, a, "", "minnano");
    }
  for (const n of p.javlibrary) add(n, n, "", "javlibrary");
  for (const n of p.manual) add(n, n, "", "manual");
  return out;
}
