// ตัวตรวจบั๊กของรุ่น 0.13.22 ที่ต้องใช้โปรแกรมจริง (docs/AUDIT-2026-12-18-ตรวจทาน-DeepSeek-0.13.22.md · BUGS ข้อ 684 685)
// เปิดโปรแกรมก่อน: powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/dev-app.ps1
// รันทั้งหมด     node scripts/check-audit-684-live.mjs
// รันบางข้อ     node scripts/check-audit-684-live.mjs 3,6,9   (เลขข้อในรายงาน AUDIT)
//
// ไม่แตะคลังของพี่กัน · สร้างหนังกับรูปทดสอบเองใน test-media/สร้าง/audit684 (ไม่ขึ้น git) เพิ่มเป็นโฟลเดอร์หนังชั่วคราว
// จบแล้วเอาปกทดสอบออก คืนรายชื่อโฟลเดอร์เดิม ลบไฟล์ทดสอบ · พังกลางทางก็คืน
// วัดด้วยวงกลม: รูปต้นฉบับมีวงกลมขาว ปกที่ได้ต้องยังกลม ถ้าถูกยืดจะเป็นวงรี
//
//   3  ครอปละเอียดแล้วปกไม่ยืด              4  เปลี่ยนรูปแล้วไม่หมุนตามรูปเก่า
//   5  บันทึกไม่สำเร็จ หน้าครอปต้องยังอยู่     6  เปลี่ยนปกตั้ง ปกนอนต้องอยู่เหมือนเดิม
//   7  รูปใหม่ใช้ไม่ได้ ค่าครอปรูปเดิมห้ามเปลี่ยน  8  กดใช้ค่านี้แล้วพัง ต้องมีข้อความบอก
//   9  สลับปกตั้งปกนอน ค่าครอปที่เก็บไว้ต้องขึ้น  10 ปกที่เก็บเป็น PNG เปิดครอปใหม่ต้องยังเป็น PNG
//   16 เปิดดูหนังตรงเฟรมที่สั่ง              24 ครอปละเอียดเปิดรูปจากโฟลเดอร์ไหนก็ได้
//   25 หนังที่อยู่ยาวเกิน 260 ตัวอักษรเปิดดูได้  26 หนังที่อยู่ยาวเปิดในหน้าเสียงและซับได้
//   28 ปกหนังผู้ใหญ่ที่ครอปให้เองคงสัดส่วนจริง เลือกตัดขอบ 2 : 3 ได้ ปกนอนเดิมอยู่ (BUGS ข้อ 694)
// แบ่งเป็นส่วนในโฟลเดอร์ check-audit-684-live/ (BUGS ข้อ 936) head · part-1 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import {
  DIR,
  INAPP,
  MOV,
  check,
  esc,
  existsSync,
  folders0,
  id,
  inv,
  js,
  orient0,
  results,
  rmSync,
  scanned,
  sleep,
  tryInv,
} from "./check-audit-684-live/head.mjs";

try {
  await import("./check-audit-684-live/part-1.mjs");
} catch (e) {
  check("-", "ตัวตรวจทำได้จนจบ", false, String(e).slice(0, 300));
} finally {
  /* ---------------------------------------------------------------- คืนของ */
  await esc().catch(() => {});
  await js("window.__pickImage=undefined").catch(() => {});
  await tryInv("mpv_stop", { unload: true }).catch(() => {});
  if (id) {
    await tryInv("link_remove", { id }).catch(() => {});
    await tryInv("link_row_update", { id, patch: { skip: true } }).catch(() => {});
  }
  await inv("set_settings", { patch: { folders: folders0, coverOrient: orient0 } }).catch((e) =>
    console.log("🔴 คืนรายชื่อโฟลเดอร์หนังไม่ได้ ต้องเอา", MOV, "ออกเองในหน้าตั้งค่า", String(e)),
  );
  await js("location.reload()").catch(() => {});
  await sleep(2500);
  await tryInv("scan_library", {}).catch(() => {});
  await scanned().catch(() => {});
  const left = await inv("get_library").then(
    (l) => l.movies.filter((m) => m.path.startsWith(MOV)).length,
    () => -1,
  );
  rmSync(INAPP, { recursive: true, force: true });
  try {
    rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    /* ไฟล์ยังถูกเปิด */
  }
  console.log(`คืนของ หนังทดสอบค้างในคลัง ${left} · ไฟล์ทดสอบ${existsSync(DIR) ? "ยังค้าง " + DIR : "ลบแล้ว"}`);
}
const bad = results.filter((r) => !r.ok);
console.log(
  `\nผ่าน ${results.length - bad.length} ตก ${bad.length}${bad.length ? `  ข้อที่ตก ${[...new Set(bad.map((r) => r.no))].join(" ")}` : ""}`,
);
process.exit(bad.length ? 1 : 0);
