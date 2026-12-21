// ตัวตรวจในโปรแกรมจริง คลิกขวารัว ๆ บนภาพหนังที่กำลังเล่น (BUGS ข้อ 175.77 พี่กันสั่ง "ลองคลิกติดกันรัวๆๆดูสิ มันมีพื้นหลังดำขึ้นมาด้วย")
// อ่านช่องที่เจาะในหน้าต่างภาพของ mpv ตรง ๆ (mpv_dev_props @in:x,y) เทียบกับเมนูบนหน้าทุกจังหวะ
//   ช่องอยู่แต่ไม่มีเมนู = เห็นพื้นดำ · มีเมนูแต่ยังไม่เจาะ = เมนูโดนภาพหนังบัง
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1) แล้ว node scripts/check-menu-rapid.mjs · ปิดเสียงระหว่างตรวจ หยุดหนังกับคืนความดังตอนจบ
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
const inv = (cmd, a = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
const fr = await c.box("[data-watch] .wframe");
const vol0 = (await inv("mpv_dev_props", { names: ["volume"] }))[0];
await inv("mpv_volume", { volume: 0 });
if ((await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
await sleep(1200);
const d = await c.evaluate("devicePixelRatio");
const [rx, ry] = (await inv("mpv_dev_props", { names: ["@rect"] }))[0].split(",").map(Number);
// จุดกลางของเมนูเป็นจุดจริงเทียบมุมหน้าต่างภาพ
const probe = async () => {
  const m = await c.box("[data-watchmenu]").catch(() => null);
  return m ? { m, px: Math.round(m.x * d - rx), py: Math.round(m.y * d - ry) } : null;
};
const spots = [
  [0.3, 0.3],
  [0.55, 0.4],
  [0.4, 0.6],
  [0.7, 0.25],
  [0.25, 0.5],
  [0.6, 0.55],
];
let dark = 0,
  hidden = 0,
  samples = 0,
  last = null;
for (const [fx, fy] of spots) {
  const x = Math.round(fr.left + fr.w * fx),
    y = Math.round(fr.top + fr.h * fy);
  await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 });
  await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 });
  const t0 = Date.now();
  while (Date.now() - t0 < 160) {
    const p = await probe();
    if (p) {
      last = p;
      const [inside] = await inv("mpv_dev_props", { names: [`@in:${p.px},${p.py}`] });
      samples++;
      // เมนูเพิ่งขึ้นยังไม่ถึง 50 ms ให้เวลาเจาะช่อง
      if (inside === "true" && Date.now() - t0 > 50) hidden++;
    } else if (last) {
      const [inside] = await inv("mpv_dev_props", { names: [`@in:${last.px},${last.py}`] });
      samples++;
      if (inside === "false" && Date.now() - t0 > 50) dark++;
    }
  }
}
await c.key("Escape");
await sleep(400);
const after = last ? (await inv("mpv_dev_props", { names: [`@in:${last.px},${last.py}`] }))[0] : "true";
check("คลิกขวารัว 6 ครั้ง เมนูไม่โดนภาพหนังบังหลังขึ้นเกิน 50 ms", hidden === 0, `โดนบัง ${hidden} จาก ${samples} จังหวะ`);
check("คลิกขวารัว 6 ครั้ง ไม่มีช่องค้างตรงที่ไม่มีเมนู (ไม่เห็นพื้นดำ)", dark === 0, `พื้นดำ ${dark} จาก ${samples} จังหวะ`);
check("ปิดเมนูแล้วช่องที่เจาะปิดกลับ ภาพหนังเต็มกรอบ", after === "true", after);
if (!(await inv("mpv_state")).paused) await c.evaluate("document.querySelector('[data-watch] .wplay')?.click()");
await sleep(300);
await inv("mpv_volume", { volume: Number(vol0) || 100 });
await closeClip();
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
