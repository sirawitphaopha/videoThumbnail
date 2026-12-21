// ตัวตรวจชุด BUGS ข้อ 113 ถึง 121 (14 พ.ย. 2569) · ทำงานกับโปรแกรมโหมดพัฒนาที่เปิดอยู่หลังสุด (scripts/dev-app.ps1)
// 113 แถบปุ่มย่อแบบ Aegisub ในแถวเหนือตาราง กลุ่มที่ไม่พอที่อยู่ในเมนูปุ่มอื่น ทุกปุ่มทำงาน · แถวแคบปุ่มคำสั่งเหลือไอคอน · หน้าต่างคุณสมบัติสคริปต์
//     แถบเลื่อนเวลาใต้ภาพ (คลิก ลาก Shift ดูด keyframe ล้อเมาส์) · ปุ่มเล่น เล่นเฉพาะบรรทัด หยุด · ปุ่มรหัสอักษรสูงเท่าปุ่มอื่น
// 114 รายการสิ่งที่ MP4 เก็บไม่ได้ · หน้าต่างใส่ซับกลับเข้าหนังบอกฟอนต์ที่ฝังเพิ่ม (ใส่จริงตรวจใน cargo test)
// 115 แหล่งเสียงของหนังมีเวลาเฟรมแรกของภาพ ไฟล์ที่ภาพเริ่มช้า 0.3 วินาทีได้ 0.3
// 116 117 เมนูซ้ายตอนพับมีคำอังกฤษใต้ไอคอน ไม่ล้น ไม่ทับจุดตัวเลข ปุ่มสูงเท่าเดิม · ไอคอนตั้งค่าเป็นฟันเฟือง
// 118 หน้าต่างส่งออก PGS เตือนข้อจำกัด ส่งออกจริงลงโฟลเดอร์ทดสอบ ffprobe อ่านไฟล์ได้ ชื่อชนต่อเลข
// 119 หน้าบิตเรตไฟล์ FLAC เส้นเพดานเป็นบิตเรตเสียงดิบ บอกเปอร์เซ็นต์ ปุ่มไปหน้ากราฟเสียง
// 120 121 แผงตั้งค่าเสียงใช้ผลลองแปลงจริง ใกล้ขนาดจริง · คำเตือนบอกกี่เท่า · แปลงเสร็จติ๊กเขียวเสียงเหมือนต้นฉบับทุกบิต
// ด่านหน้าต่างหน้าสุดตอนเริ่มและก่อนกดหรือพิมพ์ทุกครั้ง (ตรวจซ้ำทุก 3 วินาที) ตอนพี่กันทำงานอยู่ส่ง NOGATE=1 · ไม่แตะคลิปบอร์ด · ไม่เปิดกล่องเลือกไฟล์ · ภาพลง docs/report-2026-11-14/ชุด113/
// แบ่งเป็นส่วนในโฟลเดอร์ check-q113/ (BUGS ข้อ 936) head · part-1 · part-2 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { TMP, c, keep, q, results, rmSync, sleep } from "./check-q113/head.mjs";

try {
  await import("./check-q113/part-1.mjs");
  await import("./check-q113/part-2.mjs");
} finally {
  try {
    await q(
      `try { if (${JSON.stringify(keep[0])} !== null) localStorage.setItem('se-vzoom', ${JSON.stringify(keep[0])}); if (${JSON.stringify(keep[1])} !== null) localStorage.setItem('se-vauto', ${JSON.stringify(keep[1])}); } catch {} window.__subClear?.(); return 1;`,
    );
  } catch {
    /* หน้าโหลดใหม่อยู่ */
  }
  await c.send("Emulation.clearDeviceMetricsOverride", {});
  await q("location.reload(); return 1;").catch(() => {});
  await sleep(1500);
  c.close();
  rmSync(TMP, { recursive: true, force: true });
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass}/${results.length}`);
process.exit(pass === results.length ? 0 : 1);
