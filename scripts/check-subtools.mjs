// หน้าแก้ซับ ขั้น 7 เครื่องมือของซับ ASS (แผนหน้าแก้ซับ · BUGS ข้อ 109) · ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-subtools.mjs
// ① ตรรกะ สีของสไตล์ อ่านแล้วเขียนกลับเหมือนเดิม เปลี่ยนความละเอียด 720p เป็น 1080p ตัวเลขทุกช่องคูณถูก สัดส่วนภาพต่างกัน รูปวาด แท็กซ้อนใน \t
// ② กดจริง ตัวจัดการสไตล์ (เพิ่ม แก้ เปลี่ยนชื่อพร้อมบรรทัด คัดลอก ลบ ย้าย เรียง) เปลี่ยนความละเอียด ตัวช่วยแปล แล้วเลิกทำจนเอกสารเหมือนเดิม
// ③ หน้าต่างทุกบานไม่ล้น ภาพลง docs/report-2026-11-14/แก้ซับ-ขั้น7/ · ไม่เขียนไฟล์
// แบ่งเป็นส่วนในโฟลเดอร์ check-subtools/ (BUGS ข้อ 936) head · part-1 · part-2 · part-3 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { c, q, results } from "./check-subtools/head.mjs";

try {
  await import("./check-subtools/part-1.mjs");
  await import("./check-subtools/part-2.mjs");
  await import("./check-subtools/part-3.mjs");
} finally {
  await q(
    `try { localStorage.setItem('se-vauto', '1'); localStorage.removeItem('se-style-sample'); } catch {} return 1;`,
  ).catch(() => {});
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  c.close();
}
const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length} ข้อ`);
process.exit(ok === results.length ? 0 : 1);
