// ตัวตรวจในโปรแกรมจริง โหลดหน้าใหม่ตอนหนังเล่นอยู่ ภาพของ mpv ต้องหาย ไม่ค้างทับหน้าใหม่ (BUGS ข้อ 175.78 พี่กันสั่ง "ไปแก้ bug นี้ ห้ามให้เกิดแบบนี้อีก")
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1) ที่มีหนังในรายการเปิดล่าสุดของหน้าดูหนัง แล้ว node scripts/check-reload-mpv.mjs · ปิดเสียง mpv ระหว่างตรวจแล้วคืนความดัง
import { connect, sleep } from "./lib/cdp-client.mjs";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${n}${info ? `  · ${info}` : ""}`); };
let c = await connect();
const inv = (cmd, a = {}) => c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
await c.evaluate(`(async()=>{[...document.querySelectorAll('[data-navbar] button')].find(x=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click();await new Promise(r=>setTimeout(r,800));if(!document.querySelector('[data-watch] .wframe'))document.querySelector('[data-wrecent]')?.click();})()`);
await sleep(5000);
const vol0 = (await inv("mpv_dev_props", { names: ["volume"] }))[0];
await inv("mpv_volume", { volume: 0 });
if ((await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
await sleep(1500);
const before = await inv("mpv_dev_props", { names: ["@visible", "pause"] });
check("ก่อนโหลดหน้าใหม่ หนังเล่นอยู่และเห็นภาพ", before[0] === "true" && before[1] === "no", JSON.stringify(before));
await c.evaluate("location.reload()").catch(() => {});
c.close(); await sleep(5000);
c = await connect();
const after = await c.evaluate("window.__TAURI_INTERNALS__.invoke('mpv_dev_props', { names: ['@visible', 'path'] })");
check("โหลดหน้าใหม่แล้วภาพของ mpv หาย ไฟล์ปิดแล้ว", after[0] !== "true" && !after[1], JSON.stringify(after));
await c.evaluate(`window.__TAURI_INTERNALS__.invoke('mpv_volume', { volume: ${Number(vol0) || 100} })`);
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
