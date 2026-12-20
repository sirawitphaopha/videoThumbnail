/* ของที่คำสั่งแก้ซับทุกหมวดใช้ร่วมกัน ปัดเวลา เลขบรรทัดใหม่ บรรทัดใหม่จากบรรทัดเดิม (แบ่งจาก lib/subCmds.ts BUGS ข้อ 850) */
import type { SubDoc, SubEvent } from "../api";
import { snapMs } from "../subText";

/** ปัดเวลาแบบที่ไฟล์เก็บ ไม่ต่ำกว่าศูนย์ */
export const T = (ms: number, d: SubDoc) => snapMs(Math.max(0, Math.round(ms)), d);
/** ระยะเวลาตั้งต้นของบรรทัดใหม่ (Timing/Default Duration ของ Aegisub) */
export const DEFAULT_DUR = 3000;

export function newIds(d: SubDoc) {
  let n = 0;
  for (const e of d.events) n = Math.max(n, e.id);
  for (const s of d.styles) n = Math.max(n, s.id);
  return () => ++n;
}
/** บรรทัดใหม่จากบรรทัดเดิม · ล้างข้อความดิบที่อ่านจากไฟล์ ตัวเขียนจะเขียนบรรทัดนี้ใหม่ทั้งบรรทัด */
export const fresh = (e: SubEvent, id: number, patch: Partial<SubEvent> = {}): SubEvent => ({
  ...e,
  id,
  ident: null,
  pre: [],
  raw: [],
  ...patch,
});
