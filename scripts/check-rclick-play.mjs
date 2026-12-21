// ตัวตรวจในโปรแกรมจริง คลิกขวาที่ภาพหนังระหว่างเล่น หนังต้องเล่นต่อ (BUGS ข้อ 175.47 พี่กันทัก "ต่อแหล มึงลองไปเทส")
// ใช้: เปิดหน้าดูหนังพร้อมหนังในโปรแกรมทดสอบ (scripts/dev-app.ps1) แล้ว node scripts/check-rclick-play.mjs
// คลิกขวาด้วยเมาส์จำลองของ CDP ที่กลางภาพ แล้วอ่านสถานะของ mpv ก่อนและหลัง ปิดเมนูด้วย Esc แล้วหยุดหนังคืนตอนจบ
import { copyFileSync, rmSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect();
let pass = 0,
  fail = 0;
const check = (n, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${n}${info ? `  · ${info}` : ""}`);
};
const st = () => c.evaluate("window.__TAURI_INTERNALS__.invoke('mpv_state')");
// เปิดหนังทดสอบเอง ไม่ต้องให้คนเปิดค้างไว้ก่อน · ปิดเสียง
// สำเนาชื่อใหม่ทุกรอบ ไม่มีจุดที่ดูค้างไว้ หนังเรื่องนี้ยาว 20 วินาที รอบก่อนดูเกือบจบแล้วเปิดต่อที่ท้ายเรื่อง
const MOVIE = `D:\\dev\\tmp\\คลิกขวา-${Date.now()}.mkv`;
copyFileSync("test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv", MOVIE);
await c.evaluate(
  `localStorage.setItem("watch-vol", "0"); [...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === "ดูหนัง")?.click(); true`,
);
await c.ready("__watchOpen");
await c.evaluate(`window.__watchOpen(${JSON.stringify(MOVIE)}, null, 0); true`);
for (
  let i = 0;
  i < 60 &&
  !(await c.evaluate(
    "!!document.querySelector('[data-watch] .wframe') && document.querySelector('[data-wplay]')?.getAttribute('aria-disabled') !== 'true'",
  ));
  i++
)
  await sleep(250);
const fr = await c.box("[data-watch] .wframe");
if (!fr) {
  console.log("ไม่ได้อยู่หน้าดูหนังที่เปิดหนัง");
  process.exit(1);
}
// ช่องทางทดสอบเปิดหนังแบบหยุดไว้ กดเล่นเฉพาะตอนปุ่มบอกว่ายังหยุด แล้วรอจนเวลาเดินจริง
// สถานะแรกอาจเป็นของหนังเรื่องก่อน ดูว่าเวลาเดินระหว่างสองครั้งที่ถาม ไม่เดินเกินสองวินาทีกดเล่นอีกครั้ง
let s1 = await st(),
  moved = false;
for (let i = 0; i < 48 && !moved; i++) {
  if (i % 8 === 0 && s1.paused && (await c.evaluate("!!document.querySelector('[data-watch] [data-wplay=play]')")))
    await c.click("[data-watch] [data-wplay=play]");
  await sleep(250);
  const s = await st();
  moved = !s.paused && s.t > s1.t && s.t < 15;
  s1 = s;
}
check("ก่อนคลิกขวาหนังเล่นอยู่", !s1.paused, JSON.stringify(s1));
const x = fr.x,
  y = fr.y;
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 });
await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 });
await sleep(1200);
const menu = await c.evaluate("!!document.querySelector('[data-watchmenu]')");
const s2 = await st();
check("คลิกขวาแล้วเมนูขึ้น", menu);
check("คลิกขวาแล้วหนังยังเล่นต่อ เวลาเดิน", !s2.paused && s2.t > s1.t, JSON.stringify({ ก่อน: s1, หลัง: s2 }));
await c.key("Escape");
await sleep(400);
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
await c.evaluate("window.__TAURI_INTERNALS__.invoke('mpv_stop', { unload: true }).catch(() => {})");
await sleep(400);
rmSync(MOVIE, { force: true });
c.close();
