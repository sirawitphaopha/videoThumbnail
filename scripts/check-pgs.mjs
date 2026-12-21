// หน้าต่างส่งออก PGS แบบละเอียด (พี่กันสั่ง 14 พ.ย. 2569 ตัวสร้าง PGS ให้เลือก ปรับสีขอบความหนาของ SRT เทียบสี ASS กับ PGS ส่วนปรับแต่งละเอียด แก้สีหม่น หน้าขอบคุณ)
// 15 พ.ย. 2569 เพิ่ม ตัวสร้างที่สาม SeConv ของ Subtitle Edit พร้อมตัวเลือกครบ · บอกว่าชั้นหนังคือ ffmpeg กับ libass · ป้ายภาพบอกนามสกุลต้นทาง · ขนาดที่คาด
//   · เส้นแบ่งแนวนอน · ดูบรรทัดจริงของซับ SRT ได้คู่กับประโยคที่พิมพ์ · ตำแหน่งเก้าจุดกับระยะขอบซ้ายขวา · เปิดซับข้อความแบบอื่น (SAMI SBV) แล้วส่งออกได้ (BUGS ข้อ 123)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-pgs.mjs · ตอนพี่กันทำงานอยู่ส่ง NOGATE=1 · DUMP=1 พิมพ์จุดตัดบรรทัดของกล่อง ⓘ ทุกกล่อง
// ไม่เปิดกล่องเลือกไฟล์ ใช้ window.__pgsTarget · ส่งออกจริงลง D:\dev\tmp\ชั้นตรวจPGS แล้วลบตอนจบ · ไม่กดลิงก์ ไม่แตะคลิปบอร์ด
// ภาพลง docs/report-2026-11-14/ส่งออกPGS/
// แบ่งเป็นส่วนในโฟลเดอร์ check-pgs/ (BUGS ข้อ 936) head · part-1 · part-2 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { SHOT, TMP, c, optsBefore, q, results, rmSync } from "./check-pgs/head.mjs";

try {
  await import("./check-pgs/part-1.mjs");
  await import("./check-pgs/part-2.mjs");
} finally {
  await q("delete window.__pgsTarget; return 1;").catch(() => null);
  await q(
    `const v = ${JSON.stringify(optsBefore)}; ['pgs-engine', 'pgs-opts', 'pgs-style'].forEach((k, i) => { if (v[i] == null) localStorage.removeItem(k); else localStorage.setItem(k, v[i]); }); return 1;`,
  ).catch(() => null);
  await q("window.__subClear?.(); return 1;").catch(() => null);
  await c.send("Emulation.clearDeviceMetricsOverride", {}).catch(() => null);
  rmSync(TMP, { recursive: true, force: true });
}

const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ · ภาพอยู่ ${SHOT}`);
process.exit(pass === results.length ? 0 : 1);
