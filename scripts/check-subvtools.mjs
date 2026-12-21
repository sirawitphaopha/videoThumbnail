// ตัวตรวจ BUGS ข้อ 111 ส่วนที่สองและสาม เครื่องมือบนภาพของหน้าแก้ซับ (แบบ Aegisub visual_tool*.cpp กับเมนู video_context)
// ① ตรรกะพิกัดกับแท็กเทียบตัวเลขที่คิดมือจากซอร์ส Aegisub ผ่าน window.__subVisualLib
// ② ซับบนภาพนิ่งวาดด้วย libass ตำแหน่งตรง \pos กับระยะขอบ (อ่านค่าโปร่งใสของภาพซับ)
// ③ เครื่องมือกากบาท พิกัดตรงเมาส์ Shift กลับด้าน ดับเบิลคลิกย้ายบรรทัด · เครื่องมือลาก ลากเมาส์จริง Shift แกนเดียว สลับ \move กับ \pos จุดปลาย \move
//    ทุกการลากเป็นการแก้ขั้นเดียว เลิกทำแล้วเอกสารเหมือนเดิม
// ④ เมนูคลิกขวา บันทึกภาพ PNG สามแบบลงสำเนาหนังใน D:\dev\tmp (ชื่อไม่ทับกัน ขนาดตรง พื้นโปร่งใสเฉพาะแบบเฉพาะซับ) คัดลอกภาพแบบไม่แตะคลิปบอร์ด (window.__snapDry)
//    คัดลอกพิกัดลง window.__subClipOut · รีเซ็ตการเลื่อนภาพ · กดล้อเมาส์ค้างลากเลื่อนภาพ · ปุ่ม A S · ระหว่างเล่นหนังชั้นเครื่องมือหาย
// ใช้ตอนพี่กันทำงานอยู่ ไม่มีด่านหน้าต่างหน้าสุด · ภาพลง docs/report-2026-11-14/เครื่องมือบนภาพ/
// แบ่งเป็นส่วนในโฟลเดอร์ check-subvtools/ (BUGS ข้อ 936) head · part-1 · part-2 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { TMP, c, keep, q, results, rmSync } from "./check-subvtools/head.mjs";

try {
  await import("./check-subvtools/part-1.mjs");
  await import("./check-subvtools/part-2.mjs");
} finally {
  await q(
    `try { ${keep[0] == null ? "localStorage.removeItem('se-vzoom')" : `localStorage.setItem('se-vzoom', ${JSON.stringify(keep[0])})`}; ${keep[1] == null ? "localStorage.removeItem('se-vauto')" : `localStorage.setItem('se-vauto', ${JSON.stringify(keep[1])})`}; } catch {} delete window.__snapDry; window.__subClear(); return 1;`,
  ).catch(() => {});
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  c.close();
  try {
    rmSync(TMP, { recursive: true, force: true });
  } catch {
    console.log("ลบโฟลเดอร์ทดสอบไม่ได้ หนังอาจยังถูกเปิดอยู่");
  }
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length}`);
process.exit(pass === results.length ? 0 : 1);
