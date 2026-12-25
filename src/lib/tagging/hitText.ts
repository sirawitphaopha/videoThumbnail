/* บอกสั้น ๆ ว่าช่วงใหม่ไปตัดช่วงเดิมไหนบ้าง (BUGS ข้อ 1230) */
import { mainPose } from "../scene/adultTags";
import type { Hit } from "./spans";

const ONE: Record<Hit["how"], (name: string) => string> = {
  cut: (n) => `ย่อช่วง ${n} ไม่ให้ทับกัน`,
  split: (n) => `แบ่งช่วง ${n} เดิมเป็นสองช่วง`,
  gone: (n) => `แทนที่ช่วง ${n} เดิม`,
};
/** ไม่ได้ตัดอะไรคืน null */
export function hitText(hits: readonly Hit[]): string | null {
  const [first, ...rest] = hits;
  if (!first) return null;
  return rest.length ? `ปรับช่วงเดิม ${hits.length} ช่วงไม่ให้ทับกัน` : ONE[first.how](mainPose(first.name));
}
