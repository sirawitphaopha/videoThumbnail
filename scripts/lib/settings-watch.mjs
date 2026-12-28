// ตัวเฝ้าของ settings-guard.mjs รอตัวตรวจ (หมายเลขโปรเซสที่ส่งมา) จบ แล้วคืนค่าตั้งที่ต่างจากตอนเริ่ม (BUGS ข้อ 743)
// แยกไฟล์จาก settings-guard.mjs เพราะ cdp-client.mjs อ้างไฟล์นั้นอยู่ อยู่ไฟล์เดียวกันแล้วรอกันเองไม่จบ
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [owner, port] = process.argv.slice(2, 4).map(Number);
// ต้องตั้งก่อนอ่าน settings-guard.mjs ที่นั่นหาไฟล์จากโฟลเดอร์ชั่วคราว
if (process.argv[4]) process.env.TEMP = process.env.TMP = process.argv[4];
process.env.CDP_PORT = String(port);
const { connect, sleep } = await import("./cdp-client.mjs");
const { DIR, alive, fileOf, restore } = await import("./settings-guard.mjs");
const file = fileOf(port);
while (alive(owner)) await sleep(400);
const { before } = JSON.parse(readFileSync(file, "utf8"));
// โปรแกรมอาจกำลังโหลดหน้าใหม่อยู่ ลองซ้ำได้ครู่หนึ่ง
for (let i = 0; i < 20; i++) {
  try {
    const c = await connect({ guard: false });
    const diff = await restore(c.evaluate, before);
    writeFileSync(join(DIR, "settings-last.txt"), `${new Date().toISOString()} คืน ${diff.join(" ") || "ไม่มีช่องที่ต่าง"}\n`);
    rmSync(file, { force: true });
    process.exit(0);
  } catch {
    await sleep(1000);
  }
}
// โปรแกรมปิดไปแล้ว ไฟล์ค่าเดิมยังอยู่ ตัวตรวจรอบหน้าคืนให้ก่อนเริ่ม
process.exit(1);
