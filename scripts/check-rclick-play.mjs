// ตัวตรวจในโปรแกรมจริง คลิกขวาที่ภาพหนังระหว่างเล่น หนังต้องเล่นต่อ (BUGS ข้อ 175.47 พี่กันทัก "ต่อแหล มึงลองไปเทส")
// ใช้: เปิดหน้าดูหนังพร้อมหนังในโปรแกรมทดสอบ (scripts/dev-app.ps1) แล้ว node scripts/check-rclick-play.mjs
// คลิกขวาด้วยเมาส์จำลองของ CDP ที่กลางภาพ แล้วอ่านสถานะของ mpv ก่อนและหลัง ปิดเมนูด้วย Esc แล้วหยุดหนังคืนตอนจบ
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect();
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "✓" : "✗"} ${n}${info ? `  · ${info}` : ""}`); };
const st = () => c.evaluate("window.__TAURI_INTERNALS__.invoke('mpv_state')");
const fr = await c.box("[data-watch] .wframe");
if (!fr) { console.log("ไม่ได้อยู่หน้าดูหนังที่เปิดหนัง"); process.exit(1); }
const s0 = await st();
if (s0.paused) { await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()"); await sleep(600); }
const s1 = await st();
check("ก่อนคลิกขวาหนังเล่นอยู่", !s1.paused, JSON.stringify(s1));
const x = fr.x, y = fr.y;
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 });
await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 });
await sleep(1200);
const menu = await c.evaluate("!!document.querySelector('[data-watchmenu]')");
const s2 = await st();
check("คลิกขวาแล้วเมนูขึ้น", menu);
check("คลิกขวาแล้วหนังยังเล่นต่อ เวลาเดิน", !s2.paused && s2.t > s1.t, JSON.stringify({ ก่อน: s1, หลัง: s2 }));
await c.key("Escape"); await sleep(400);
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
