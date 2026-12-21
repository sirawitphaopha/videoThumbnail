// หน้าแก้ซับ (แผนหน้าแก้ซับ · BUGS ข้อ 109) · ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-subedit.mjs
// ขั้น 2 store เลิกทำทำซ้ำ พิมพ์ต่อเนื่องนับขั้นเดียว สลับหน้าแล้วไม่หาย บันทึกอัตโนมัติแล้วเปิดคืน หน้าต่างถามตอนปิดโปรแกรม บันทึกทับจริง
// ขั้น 3 หน้าแก้ซับบนจอ เปิดซับในหนังกับไฟล์ ASS SRT พิมพ์ แก้เวลา แท็ก ฟอนต์ แทรก แยก รวม ลบ เลือกหลายแถว บันทึก ไฟล์ถูกแก้จากที่อื่น บันทึกเป็น SRT ชื่อชน เปลี่ยนเป็น ASS ถามก่อนเปลี่ยนแทร็ก 2,000 บรรทัด ขนาดจอ
// ทำงานกับสำเนาไฟล์ทดสอบใน D:\dev\tmp\ชั้นแก้ซับ เท่านั้น · บันทึกทับส่งสำเนาเดิมลงถังขยะจริง · กดปุ่มปิดจริงแต่ตั้ง __closeDry ไม่ให้ปิด
// แบ่งเป็นส่วนในโฟลเดอร์ check-subedit/ (BUGS ข้อ 936) head · part-1 · part-2 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { S, c, nav, q, results } from "./check-subedit/head.mjs";

try {
  await import("./check-subedit/part-1.mjs");
  await import("./check-subedit/part-2.mjs");
} finally {
  await q(
    `${S}?.closeDoc(); window.__subClear?.(); delete window.__closeDry; delete window.__closedDry; return 1;`,
  ).catch(() => {});
  await nav("ชั้นวางหนัง").catch(() => {});
  await c.send("Emulation.clearDeviceMetricsOverride", {}).catch(() => {});
}
const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length}`);
process.exit(ok === results.length ? 0 : 1);
