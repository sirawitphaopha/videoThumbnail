/* เปลี่ยนชื่อหนังแล้ว บอกว่าซับกับรูปข้างหนังตามไปไหม ไฟล์ไหนยังอยู่ชื่อเดิมเพราะอะไร (BUGS ข้อ 1526) */
import type { BesideLeft } from "./api";

/** รายชื่อที่ไม่ได้ตามไป ไม่เกินสามไฟล์ ที่เหลือบอกจำนวน */
export function leftList(left: BesideLeft[]): string {
  const shown = left.slice(0, 3).map((l) => `${l.name} ${l.why}`);
  const more = left.length - shown.length;
  return [...shown, ...(more > 0 ? [`และอีก ${more} ไฟล์`] : [])].join("  ");
}

/** null คือไม่มีไฟล์ข้างหนัง ไม่ต้องบอกอะไร */
export function besideSay({ followed, left }: { followed: number; left: BesideLeft[] }) {
  if (left.length)
    return {
      kind: "warn" as const,
      title: `เปลี่ยนชื่อหนังแล้ว แต่ไฟล์ข้างหนัง ${left.length} ไฟล์ยังอยู่ชื่อเดิม`,
      detail: leftList(left),
    };
  if (!followed) return null;
  return {
    kind: "ok" as const,
    title: "เปลี่ยนชื่อหนังแล้ว",
    detail: `ซับและไฟล์ข้างหนังเปลี่ยนชื่อตาม ${followed} ไฟล์`,
  };
}
