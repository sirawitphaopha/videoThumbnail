// ชุด 11 ของ BUGS.md หน้าตั้งค่า ชั้นวาง กับหน้าเสียงและซับ · ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-settings.mjs
// ข้อ 7 ปุ่มกลับค่าตั้งต้น · 88 ความจุไดรฟ์ ไดรฟ์เต็ม เตือนชั้นวาง เตือนการ์ดเก็บรูป · 91 ปุ่มเสียงหลักวงกลมกับ ⓘ · 92 ที่เก็บไฟล์แยก · 93 การ์ดวิธีจาง
// AUDIT 33 จำนวนเรื่องใต้โฟลเดอร์ · 135 แถบแดงที่เดียว · 136 ค่ารูปกราฟไม่เด้งกลับ · 137 ไม่ชี้ไฟล์ docs · 155 ช่องที่ปิดอยู่บอกเหตุผล
// ไดรฟ์ใกล้เต็มกับไดรฟ์เต็มใช้ทางลัดรุ่นทดสอบ (__driveSample __settingsFail) เพราะทำของจริงไม่ได้ · คืนค่ารูปกราฟกับแบบส่วนตั้งค่าแทร็กเดิมตอนจบ
// แบ่งเป็นส่วนในโฟลเดอร์ check-settings/ (BUGS ข้อ 936) head · part-1 · part-2 · part-3 · part-4 · part-5 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { OUT, before, c, inv, nav, q, results, tpBefore } from "./check-settings/head.mjs";

try {
  await import("./check-settings/part-1.mjs");
  await import("./check-settings/part-2.mjs");
  await import("./check-settings/part-3.mjs");
  await import("./check-settings/part-4.mjs");
  await import("./check-settings/part-5.mjs");
} finally {
  await inv("dev_fake_free", { bytes: 0 }).catch(() => null);
  await q("document.getElementById('_showall')?.remove();").catch(() => null);
  await q("delete window.__driveSample; delete window.__settingsFail; window.__driveReload?.();").catch(() => null);
  await inv("set_settings", {
    patch: { graphImg: before.graphImg, linkStores: before.linkStores, linkStore: before.linkStore },
  }).catch(() => null);
  if (tpBefore) await q(`window.__setTrackPanel(${JSON.stringify(tpBefore)}, false);`).catch(() => null);
  await nav("ชั้นวางหนัง").catch(() => null);
  await c.send("Emulation.clearDeviceMetricsOverride", {}).catch(() => null);
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ · ภาพอยู่ ${OUT}`);
process.exit(pass === results.length ? 0 : 1);
