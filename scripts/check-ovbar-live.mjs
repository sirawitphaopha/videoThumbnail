// ตัวตรวจแถบเลื่อนลอยตัวกลาง (components/OverlayScrollbar.tsx) ในโปรแกรมจริง (BUGS ข้อ 1053)
// หมุนล้อแล้วโผล่ชิดขอบขวาของกล่อง · ลากแล้วเนื้อหาตามมือ · ชี้ค้างไม่จาง · เอาเมาส์ออกแล้วจางหมดและไม่รับเมาส์ · โปรแกรมเลื่อนให้เองไม่โผล่
// ใช้หัวข้อขอบคุณในหน้าตั้งค่า (ยาวเสมอ) คืนหัวข้อกับหน้าเดิมตอนจบ · node scripts/check-ovbar-live.mjs [ไฟล์ภาพ] [--prove ทำแถบให้จับไม่ได้ชั่วคราว ต้องแดง]
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect({ guard: false });
const prove = process.argv.includes("--prove"),
  out = process.argv.slice(2).find((a) => !a.startsWith("--"));
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const NAV = `[...document.querySelectorAll("[data-navlist] button.nav")]`;
const home = await c.evaluate(`${NAV}.findIndex((b) => b.classList.contains("on"))`);
await c.evaluate(`${NAV}.find((b) => b.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า").click()`);
await sleep(700);
const sec = await c.evaluate(`document.querySelector("[data-setnav].on")?.dataset.setnav ?? ""`);
await c.evaluate(`document.querySelector('[data-setnav="thanks"]').click()`);
await sleep(700);
// กล่องที่เลื่อนได้สูงสุดบนจอ
await c.evaluate(`(() => {
  const all = [...document.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.getClientRects().length && e.clientHeight > 200);
  window.__ovBox = all.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0];
})()`);
if (prove)
  await c.evaluate(
    `document.head.insertAdjacentHTML("beforeend", "<style id=ovprove>.ovthumb{pointer-events:none!important;margin-left:-30px}</style>")`,
  );
const state = () =>
  c.evaluate(`(() => {
    const b = window.__ovBox, r = b.getBoundingClientRect(), t = document.querySelector(".ovthumb:not(.ovthumb-h)"), q = t.getBoundingClientRect(), s = getComputedStyle(t);
    return { y: Math.round(b.scrollTop), run: b.scrollHeight - b.clientHeight, high: b.clientHeight, จาง: +(+s.opacity).toFixed(2), รับเมาส์: s.pointerEvents, ห่างขอบ: Math.round(r.right - q.right), x: q.left + q.width / 2, ty: q.top + q.height / 2, len: q.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  })()`);
const mouse = (type, x, y, more = {}) => c.send("Input.dispatchMouseEvent", { type, x, y, ...more });

const s0 = await state();
await c.evaluate(`window.__ovBox.scrollTop = 0`);
await mouse("mouseMoved", s0.cx, s0.cy);
await sleep(2400);
await mouse("mouseWheel", s0.cx, s0.cy, { deltaX: 0, deltaY: 400 });
await sleep(700);
const a = await state();
check("หมุนล้อแล้วแถบโผล่ ชิดขอบขวาของกล่อง", a.y > 0 && a.จาง > 0 && a.ห่างขอบ >= 0 && a.ห่างขอบ <= 8, a);
await mouse("mouseMoved", a.x, a.ty);
await sleep(1500);
const b = await state();
check("ชี้ที่แถบค้างไว้ ไม่จาง รับเมาส์", b.จาง === 1 && b.รับเมาส์ === "auto", b);
if (out) await c.shotRect(out, b.x - 60, b.ty - b.len / 2 - 20, 70, b.len + 40);
await mouse("mousePressed", b.x, b.ty, { button: "left", buttons: 1, clickCount: 1 });
for (let i = 1; i <= 5; i++) await mouse("mouseMoved", b.x, b.ty + i * 20, { button: "left", buttons: 1 });
await sleep(120);
const d = await state();
await mouse("mouseReleased", b.x, b.ty + 100, { button: "left", buttons: 0, clickCount: 1 });
check("ลากลง 100 จุด แถบลงตามมือ เนื้อหาเลื่อนตามสัดส่วน", Math.abs(d.ty - b.ty - 100) <= 4 && d.y > b.y, {
  แถบลง: Math.round(d.ty - b.ty),
  เนื้อหา: [b.y, d.y],
});
await mouse("mouseMoved", s0.cx, s0.cy);
await sleep(2600);
const e = await state();
check("เอาเมาส์ออก จางหมดและไม่รับเมาส์", e.จาง === 0 && e.รับเมาส์ === "none", e);
await c.evaluate(`window.__ovBox.scrollTop = ${s0.y}`);
if (sec) await c.evaluate(`document.querySelector('[data-setnav="${sec}"]').click()`);
await c.evaluate(
  `${NAV}[${Math.max(0, home)}].click(); delete window.__ovBox; document.getElementById("ovprove")?.remove()`,
);
c.close();
console.log(bad ? `ตก ${bad}` : "ผ่านครบ 4 ข้อ");
process.exit(bad ? 1 : 0);
