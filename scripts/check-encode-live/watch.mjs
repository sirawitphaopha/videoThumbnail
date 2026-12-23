// ตัวเฝ้าของตัวตรวจหน้า encode ในโปรแกรมจริง รอตัวตรวจจบแล้วคืนข้อมูลจริง (BUGS ข้อ 1069) · guard.mjs เป็นคนเปิด
// ตัวตรวจจบปกติคืนเองและลบใบจดแล้ว ตัวเฝ้าไม่ทำอะไร · เหลือใบจดแปลว่าตัวตรวจล้มกลางทาง
import { alive } from "../lib/settings-guard.mjs";
import { dropNote, putBack, readNote, sleep } from "./guard.mjs";

const [owner, port] = process.argv.slice(2).map(Number);
process.env.CDP_PORT = String(port);
const { connect } = await import("../lib/cdp-client.mjs");
while (alive(owner)) await sleep(400);
for (let i = 0; i < 30; i++) {
  const note = readNote(port);
  if (!note || note.owner !== owner) process.exit(0);
  try {
    const c = await connect({ guard: false });
    await putBack(c.evaluate, note);
    dropNote(port);
    process.exit(0);
  } catch {
    // โปรแกรมอาจกำลังโหลดหน้าใหม่หรือสร้างใหม่อยู่
    await sleep(2000);
  }
}
// โปรแกรมปิดไปแล้ว ใบจดยังอยู่ ตัวตรวจรอบหน้าคืนให้ก่อนเริ่ม
process.exit(1);
