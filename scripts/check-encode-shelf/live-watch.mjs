// ตัวเฝ้าของตัวตรวจชั้นไฟล์ที่แปลงในโปรแกรมจริง ตัวตรวจล้มกลางทางแล้วคืนโฟลเดอร์ของชั้นกับสวิตช์เก็บปกเต็ม (BUGS ข้อ 1105) · live-guard.mjs เป็นคนเปิด
import { readNote, sleep } from "../check-encode-live/guard.mjs";
import { alive } from "../lib/settings-guard.mjs";
import { putShelfBack, readShelfNote } from "./live-guard.mjs";

const [owner, port] = process.argv.slice(2).map(Number);
process.env.CDP_PORT = String(port);
const { connect } = await import("../lib/cdp-client.mjs");
while (alive(owner)) await sleep(400);
// ตัวเฝ้าเดิมคืนประวัติการแปลงก่อน อ่านชั้นหลังจากนั้นเรื่องของตัวตรวจจึงหลุดจากชั้น
for (let i = 0; i < 120 && readNote(port); i++) await sleep(1000);
for (let i = 0; i < 30; i++) {
  const note = readShelfNote(port);
  if (note?.owner !== owner) process.exit(0);
  try {
    const c = await connect({ guard: false });
    await putShelfBack(c.evaluate, note, port);
    process.exit(0);
  } catch {
    // โปรแกรมอาจกำลังโหลดหน้าใหม่หรือสร้างใหม่อยู่
    await sleep(2000);
  }
}
// โปรแกรมปิดไปแล้ว ใบจดยังอยู่ ตัวตรวจรอบหน้าคืนให้ก่อนเริ่ม
process.exit(1);
