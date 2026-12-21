// หน้าแก้ซับ ขั้น 6 คำสั่งเมนูเวลาและแก้ไข (แผนหน้าแก้ซับ · BUGS ข้อ 109) · ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-subcmds.mjs
// ① ตรรกะล้วน (window.__subCmdsLib) เทียบตัวเลขที่คิดมือจากซอร์ส Aegisub dialog_timing_processor.cpp กับ command/*.cpp
// ② กดจริงผ่านปุ่ม เมนู หน้าต่าง และคีย์ลัดในโปรแกรม กับหนังทดสอบ ฉากตัด (2025).mkv (24 fps keyframe 0 4 8 10 12 16 วินาที)
//    ซับที่ฝังในหนังมีบรรทัดความคิดเห็นอยู่แถวแรก (ลำดับที่ ffmpeg ใส่) ตัวตรวจจึงหาบรรทัดจากเวลา ไม่ใช้เลขแถว
//    ทุกคำสั่งเลิกทำแล้วเอกสารกลับเหมือนเดิมทุกช่อง · ปิด AUTO ระหว่างตรวจ เลือกบรรทัดแล้วภาพไม่ย้าย
// ③ หน้าตาแถบกับเมนูที่หน้าต่าง 1280 × 800 ทั้งเมนูซ้ายย่อและกาง ภาพลง docs/report-2026-11-14/แก้ซับ-ขั้น6/
// ไม่เขียนไฟล์ ไม่แตะคลิปบอร์ดของคนที่ใช้คอม (คัดลอกลง window.__subClipOut วางจาก window.__subClip)
// แบ่งเป็นส่วนในโฟลเดอร์ check-subcmds/ (BUGS ข้อ 936) head · part-1 · part-2 · part-3 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { c, q, results } from "./check-subcmds/head.mjs";

try {
  await import("./check-subcmds/part-1.mjs");
  await import("./check-subcmds/part-2.mjs");
  await import("./check-subcmds/part-3.mjs");
} finally {
  await q(
    `try { delete window.__subClip; delete window.__subClipOut; for (const k of ['se-shift', 'se-shift-hist', 'se-post', 'se-select', 'se-over', 'se-find']) localStorage.removeItem(k); localStorage.setItem('se-vauto', '1'); } catch {} return 1;`,
  ).catch(() => {});
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  c.close();
}
const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length} ข้อ`);
process.exit(ok === results.length ? 0 : 1);
