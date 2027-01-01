/* เปลี่ยนชื่อหนังแล้ว บอกว่าซับกับรูปข้างหนังตามไปไหม ไฟล์ไหนยังอยู่ชื่อเดิมเพราะอะไร (BUGS ข้อ 1526) */
import type { BesideLeft } from "./api";

/** รายชื่อที่ไม่ได้ตามไป ไม่เกินสามไฟล์ ที่เหลือบอกจำนวน */
export function leftList(left: BesideLeft[], unit = "ไฟล์"): string {
  const shown = left.slice(0, 3).map((l) => `${l.name} ${l.why}`);
  const more = left.length - shown.length;
  return [...shown, ...(more > 0 ? [`และอีก ${more} ${unit}`] : [])].join("  ");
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

/** ผลตั้งชื่อทั้งชุด บอกครบว่าเปลี่ยนไปแล้วกี่เรื่อง เรื่องไหนไม่ได้เพราะอะไร (BUGS ข้อ 1526) */
export function batchSay({ done, left, failed }: { done: number; left: BesideLeft[]; failed: BesideLeft[] }) {
  const beside = left.length ? [`ไฟล์ข้างหนัง ${left.length} ไฟล์ยังอยู่ชื่อเดิม  ${leftList(left)}`] : [];
  if (failed.length)
    return {
      kind: done ? ("warn" as const) : ("bad" as const),
      title: done ? `เปลี่ยนชื่อแล้ว ${done} เรื่อง ไม่ได้ ${failed.length} เรื่อง` : "เปลี่ยนชื่อไม่สำเร็จ",
      detail: [leftList(failed, "เรื่อง"), ...beside].join("  "),
    };
  return {
    kind: left.length ? ("warn" as const) : ("ok" as const),
    title: `เปลี่ยนชื่อไฟล์แล้ว ${done} เรื่อง`,
    detail: beside[0] ?? "ย้ายไฟล์ข้างเคียงและจดลงบันทึกการใช้งานแล้ว เปิดหน้าต่างนี้อีกครั้งกดย้อนกลับได้",
  };
}
