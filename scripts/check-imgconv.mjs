// หน้าต่างแปลงซับภาพเป็นซับภาพ (BUGS ข้อ 125 · ImgConvDialog.tsx · imgconv.rs)
// พี่กันสั่ง 15 พ.ย. 2569 "เอามาก็ดีนะ ตอนระบบแปลงจากซับภาพเป็นซับภาพ" แล้ว "ส่วนของ UXUI เอามาจากเจ้านั้นได้นะ แปลงมา เเละเสริมของเราถ้ามีจุดที่อยากเพิ่ม"
// ตรวจ ปุ่มเปิดในตัวดูซับรูปภาพ · ขนาดหน้าต่าง · ที่เก็บตั้งเองไม่ชนไฟล์ · ภาพต้นทางกับภาพที่จะได้ · เปลี่ยนขนาดจอแล้วตำแหน่งตามสัดส่วน · เลื่อนเวลา
//   · VobSub เหลือไม่เกิน 4 สีในภาพตัวอย่าง · แปลงจริงสามชนิด (PGS VobSub BDN XML) อ่านกลับด้วย ffprobe · ไม่เขียนทับ ตั้งชื่อใหม่ต่อเลข
//   · Subtitle Edit ซ่อนตัวเลือกที่ทำไม่ได้ · ไฟล์ที่ BDSup2Sub++ อ่านไม่ได้บอกให้ใช้ Subtitle Edit แล้วกดสลับได้ · ซับรูปในไฟล์ MKV · จำค่าที่ตั้ง ค่าตั้งต้น Esc
//   · แถวตั้งค่าไม่ล้นไม่ซ้อน · จุดตัดบรรทัดของกล่อง ⓘ ทุกกล่อง
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-imgconv.mjs · ตอนพี่กันทำงานอยู่ส่ง NOGATE=1 · DUMP=1 พิมพ์จุดตัดบรรทัดของกล่อง ⓘ
// ไม่เปิดกล่องเลือกไฟล์ ใช้ window.__imgTarget · ไม่เปิด Explorer ใช้ window.__openDry · เขียนไฟล์ลง D:\dev\tmp\ชั้นตรวจแปลงซับภาพ แล้วลบตอนจบ
// ภาพลง docs/report-2026-11-15/แปลงซับภาพ/
// แบ่งเป็นส่วนในโฟลเดอร์ check-imgconv/ (BUGS ข้อ 936) head · part-1 · part-2 · baseline (จัดเส้นฐาน ข้อ 983.1) · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { SHOT, TMP, c, optsBefore, q, results, rmSync, viewBefore } from "./check-imgconv/head.mjs";

try {
  await import("./check-imgconv/part-1.mjs");
  await import("./check-imgconv/part-2.mjs");
  await import("./check-imgconv/baseline.mjs");
} finally {
  await q(
    "delete window.__imgTarget; delete window.__openDry; delete window.__openDryLog; delete window.__icvSrcFail; return 1;",
  ).catch(() => null);
  await q(
    `const v = ${JSON.stringify(optsBefore)}; if (v == null) localStorage.removeItem('imgconv-opts'); else localStorage.setItem('imgconv-opts', v); const w = ${JSON.stringify(viewBefore)}; if (w == null) localStorage.removeItem('imgconv-view'); else localStorage.setItem('imgconv-view', w); return 1;`,
  ).catch(() => null);
  await q("window.__subClear?.(); return 1;").catch(() => null);
  await c.send("Emulation.clearDeviceMetricsOverride", {}).catch(() => null);
  rmSync(TMP, { recursive: true, force: true });
}

const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ · ภาพอยู่ ${SHOT}`);
process.exit(pass === results.length ? 0 : 1);
