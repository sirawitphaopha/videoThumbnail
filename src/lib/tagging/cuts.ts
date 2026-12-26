/* เส้นแบ่งซีน ที่โปรแกรมแบ่งให้จากจอดำกับสีของภาพ และที่ผู้ใช้แก้เอง (BUGS ข้อ 1231 · แผนขั้น 5 · แผนใหญ่ข้อ 1.42) · ฟังก์ชันล้วน
   ยังไม่เคยแก้ใช้เส้นที่แน่ของโปรแกรม · แก้ครั้งแรกเก็บทั้งชุดเป็นของผู้ใช้ โปรแกรมไม่ยุ่งอีก */
import type { MapCut } from "../api";

/** own ผู้ใช้แก้เองแล้ว · maybe จุดที่น่าจะเปลี่ยนซีน ยังไม่นับจนกว่าจะกดรับ */
export type SceneCuts = { list: readonly number[]; own: boolean; maybe: readonly number[] };

/** สองเส้นชิดกว่านี้เป็นเส้นเดียวกัน วินาที */
const APART = 5,
  /** น่าจะเปลี่ยนซีนใกล้เส้นที่มีแล้วเท่านี้ ไม่ต้องบอกซ้ำ */
  KNOWN = 60;
const near = (list: readonly number[], t: number, by: number) => list.some((c) => Math.abs(c - t) < by);

export function cutsOf(own: readonly number[] | null, made: readonly MapCut[]): SceneCuts {
  const list = own ?? made.filter((c) => c.sure).map((c) => c.at),
    maybe = made.filter((c) => !c.sure && !near(list, c.at, KNOWN)).map((c) => c.at);
  return { list, own: !!own, maybe };
}

const sorted = (list: readonly number[]) => [...list].sort((a, b) => a - b);
/** ชิดเส้นเดิมหรือชิดหัวท้ายเรื่อง ได้ก้อนเดิม */
export function addCut(list: readonly number[], t: number, length: number): readonly number[] {
  return t < APART || t > length - APART || near(list, t, APART) ? list : sorted([...list, t]);
}
export const dropCut = (list: readonly number[], t: number) => (list.includes(t) ? list.filter((c) => c !== t) : list);
/** ลากข้ามเส้นข้าง ๆ ไม่ได้ หยุดก่อนชน */
export function moveCut(list: readonly number[], from: number, to: number, length: number): readonly number[] {
  const all = sorted(list),
    i = all.indexOf(from);
  if (i < 0) return list;
  const lo = (all[i - 1] ?? 0) + APART,
    hi = (all[i + 1] ?? length) - APART,
    at = Math.min(Math.max(to, lo), hi);
  return at === from || lo > hi ? list : all.map((c) => (c === from ? at : c));
}
/** เส้นที่อยู่ตรงภาพนี้ */
export const cutAt = (list: readonly number[], t: number, by = 1) => list.find((c) => Math.abs(c - t) < by) ?? null;
