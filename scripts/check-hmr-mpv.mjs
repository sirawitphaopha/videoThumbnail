// ตัวตรวจในโปรแกรมจริง โหมดพัฒนาถอดหน้าดูหนังแล้วใส่ใหม่ตอนหนังเล่นอยู่ (แก้โค้ดหน้าดูหนัง) หนังต้องเปิดกลับมาเอง ไม่ขึ้นว่า mpv เปิดไฟล์หนังไม่สำเร็จ
// (BUGS ข้อ 175.95 "ทำไมภาพไม่ขึ้น" กับ 175.99 "เป็นอะไรอีก" คำสั่งปิดไฟล์ตอนถอดหน้าไปถึง mpv หลังคำสั่งเปิดของหน้าที่ใส่กลับ)
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1) ที่มีหนังในรายการเปิดล่าสุดของหน้าดูหนัง แล้ว node scripts/check-hmr-mpv.mjs [จำนวนรอบ] [ช่วงห่างของรอบคู่ มิลลิวินาที]
// แตะเวลาแก้ไฟล์ของ src/pages/watch/WatchPage.tsx ให้ vite ส่งหน้าใหม่ ไม่เปลี่ยนเนื้อไฟล์ · ปิดเสียง mpv ระหว่างตรวจแล้วคืนความดัง
import fs from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const ROUNDS = Number(process.argv[2]) || 4;
const GAP = Number(process.argv[3]) || 600;
const FILE = new URL("../src/pages/watch/WatchPage.tsx", import.meta.url);
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${n}${info ? `  · ${info}` : ""}`); };
const c = await connect();
const inv = (cmd, a = {}) => c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
await c.evaluate(`(async()=>{[...document.querySelectorAll('[data-navbar] button')].find(x=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click();await new Promise(r=>setTimeout(r,800));if(!document.querySelector('[data-watch] .wframe'))document.querySelector('[data-wrecent]')?.click();})()`);
await sleep(5000);
const vol0 = (await inv("mpv_dev_props", { names: ["volume"] }))[0];
await inv("mpv_volume", { volume: 0 });
const errText = () => c.evaluate(`[...document.querySelectorAll('[data-watch] *')].map(x=>x.childElementCount?'':x.textContent).find(t=>t.includes('เปิดหนังด้วย mpv ไม่ได้'))||''`);
for (let r = 1; r <= ROUNDS; r++) {
  if ((await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
  await sleep(1500);
  const before = await inv("mpv_dev_props", { names: ["@visible", "path"] });
  // รอบคู่แตะสองครั้งห่าง GAP มิลลิวินาที หน้าที่ใส่กลับรอบแรกยังเปิดหนังไม่เสร็จก็โดนถอดอีก คำสั่งปิดของรอบแรกต้องไม่ไปปิดหนังของรอบหลัง
  const now = new Date(); fs.utimesSync(FILE, now, now);
  if (r % 2 === 0) { await sleep(GAP); const t2 = new Date(); fs.utimesSync(FILE, t2, t2); }
  await sleep(6000);
  const after = await inv("mpv_dev_props", { names: ["@visible", "path"] });
  const err = await errText();
  check(`รอบ ${r}${r % 2 === 0 ? " แตะสองครั้ง" : ""} หน้าใส่กลับแล้วหนังเปิดเรื่องเดิม เห็นภาพ ไม่มีกล่องแดง`, after[0] === "true" && after[1] === before[1] && !err, `ก่อน ${JSON.stringify(before)} หลัง ${JSON.stringify(after)}${err ? ` ข้อความ ${err}` : ""}`);
}
await inv("mpv_watch_pause", { paused: true }).catch(() => {});
await c.evaluate("document.querySelector('[data-watch] .wplay[aria-pressed=true]')?.click()").catch(() => {});
await inv("mpv_volume", { volume: Number(vol0) || 100 });
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
