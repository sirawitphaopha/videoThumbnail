// ตัวตรวจในโปรแกรมจริง คลิกขวาบนภาพหนังแล้วเมนูต้องไม่กระพริบ (BUGS ข้อ 175.74 พี่กันทัก "คลิกขวาเเล้วเมนูมันกระพริบ นี่เธอเทสเเล้วจริงดิ")
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1) แล้ว node scripts/check-menu-flicker.mjs
// นับว่าช่วง 1.5 วินาทีหลังคลิกขวา เมนูโดนซ่อนกี่ครั้ง (คลาส mpv-hole-wait หรือ mpv-cover-wait บน html) กับความทึบของเมนูทุกเฟรมจอ · ปิดเมนูด้วย Esc ตอนจบ
import { connect, sleep } from "./lib/cdp-client.mjs";
import { openClip } from "./lib/watch-clip.mjs";
const c = await connect();
const closeClip = await openClip(c);
let pass = 0,
  fail = 0;
const check = (n, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${n}${info ? `  · ${info}` : ""}`);
};
const fr = await c.box("[data-watch] .wframe");
const inv = (cmd, a = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
const vol0 = (await inv("mpv_dev_props", { names: ["volume"] }))[0];
await inv("mpv_volume", { volume: 0 });
// ลองตอนหนังกำลังเล่น พี่กันสั่ง "มึงก็คลิกขวาตอนหนังเล่นสิวะ"
if ((await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
await sleep(1200);
await c.evaluate(`(() => {
  window.__flick = { on: 0, frames: [] };
  const h = document.documentElement;
  let was = false;
  new MutationObserver(() => { const now = h.classList.contains("mpv-hole-wait") || h.classList.contains("mpv-cover-wait"); if (now && !was) window.__flick.on++; was = now; }).observe(h, { attributes: true, attributeFilter: ["class"] });
  const t0 = performance.now();
  const tick = () => { const m = document.querySelector("[data-watchmenu]"); window.__flick.frames.push(m ? Number(getComputedStyle(m).opacity).toFixed(2) : "-"); if (performance.now() - t0 < 1500) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`);
const x = fr.x,
  y = fr.y;
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 });
await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 });
await sleep(1700);
const f = await c.evaluate("window.__flick");
// เมนูขึ้นแล้วต้องไม่กลับไปโปร่งใสอีก (ความทึบ 0 หลังเคยทึบ 1 = กระพริบ)
const seq = f.frames.filter((v) => v !== "-").map(Number);
let blinks = 0,
  seen = false;
for (const v of seq) {
  if (v >= 0.99) seen = true;
  else if (seen && v < 0.5) {
    blinks++;
    seen = false;
  }
}
check("หลังคลิกขวาเมนูโดนซ่อนรอเจาะช่องไม่เกินหนึ่งครั้ง", f.on <= 1, `ซ่อน ${f.on} ครั้ง`);
check("เมนูขึ้นแล้วไม่กลับไปโปร่งใสอีก (ไม่กระพริบ)", blinks === 0, `กระพริบ ${blinks} ครั้ง · ความทึบทีละเฟรม ${seq.join(" ")}`);
await c.key("Escape");
await sleep(300);
if (!(await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
await sleep(300);
await inv("mpv_volume", { volume: Number(vol0) || 100 });
await closeClip();
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
