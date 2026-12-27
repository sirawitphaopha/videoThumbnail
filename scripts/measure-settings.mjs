// วัดความลื่นของหน้าตั้งค่าในโปรแกรมจริง กดหัวข้อแล้วขึ้นช้าแค่ไหน เลื่อนแล้วกระตุกไหม และผังไฟล์ตอนกางทั้งหมด (BUGS ข้อ 1278)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/measure-settings.mjs [--only=tree|nav] [--save=<ไฟล์.json>] [--fresh]
// --fresh โหลดหน้าใหม่แล้วเปิดทุกหน้าของเมนูซ้ายก่อนหนึ่งรอบ สองรอบที่เทียบกันจะได้เริ่มจากสภาพเดียวกัน
// อ่านเลข · ปล่อยเครื่องว่างก่อนวัด และอย่าเพิ่งแก้หรือสร้างไฟล์ในโปรเจกต์ โหมดพัฒนาโหลดโค้ดสดแล้วเลขเพี้ยน
//   show กดแล้วกี่ ms จอขึ้นภาพแรก · worst เฟรมที่นานสุดตอนเลื่อน · slow เฟรมที่เกิน 34 ms (ตามองเห็นสะดุด) · busy หมุนล้อหนึ่งคลิกหน้าจอทำงานกี่ ms
//   shown ภาพที่ขึ้นจอต่อวินาทีตอนเลื่อนต่อเนื่อง แยกตามความเร็ว จุดต่อวินาที
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const only = arg("only");
const c = await connect();
if (process.argv.includes("--fresh")) {
  await c.evaluate("location.reload()").catch(() => {});
  for (let i = 0; i < 100; i++) {
    await sleep(300);
    if (await c.evaluate("document.querySelectorAll('[data-navbar] button').length > 4").catch(() => false)) break;
  }
  await sleep(1500);
  const pages = await c.evaluate("document.querySelectorAll('[data-navbar] [data-nav]').length");
  for (let i = 0; i < pages; i++) {
    await c.evaluate(`document.querySelectorAll("[data-navbar] [data-nav]")[${i}]?.click()`);
    await sleep(700);
  }
}
const q = (js) => c.evaluate(`(async () => { ${js} })()`);

/** กดของหนึ่งชิ้น แล้วนับจนจอขึ้นภาพ */
const press = (find) =>
  q(`const el = ${find}; if (!el) return null;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); const t = performance.now(); el.click(); const sync = performance.now() - t;
    await new Promise((r) => requestAnimationFrame(() => { const m = new MessageChannel(); m.port1.onmessage = r; m.port2.postMessage(0); }));
    return { sync: +sync.toFixed(1), show: +(performance.now() - t).toFixed(1) };`);

/** เวลาที่หน้าจอทำงานสะสม โค้ด คิดสไตล์ และจัดวาง หน่วย ms */
await c.send("Performance.enable");
async function worked() {
  const r = await c.send("Performance.getMetrics"),
    list = r.metrics ?? r.result.metrics;
  return ["ScriptDuration", "RecalcStyleDuration", "LayoutDuration"].reduce(
    (n, k) => n + (list.find((x) => x.name === k)?.value ?? 0) * 1000,
    0,
  );
}

/** เลื่อนกล่องด้วยล้อเมาส์จริง แล้วเก็บเวลาทุกเฟรม */
async function wheel(find, ticks = 40, step = 240, gap = 12) {
  const at = await q(`const el = ${find}; if (!el || el.scrollHeight - el.clientHeight < 8) return null;
    const b = el.getBoundingClientRect(); el.scrollTop = 0; window.__gaps = []; const me = (window.__gapOn = {}); let was = performance.now();
    const tick = (t) => { window.__gaps.push(t - was); was = t; if (window.__gapOn === me) requestAnimationFrame(tick); }; requestAnimationFrame((t) => { was = t; requestAnimationFrame(tick); });
    return { x: b.left + b.width * 0.6, y: b.top + b.height * 0.6 };`);
  if (!at) return null;
  const from = await worked();
  for (let i = 0; i < ticks; i++) {
    await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at.x, y: at.y, deltaX: 0, deltaY: step });
    await sleep(gap);
  }
  await sleep(200);
  const busy = +(((await worked()) - from) / ticks).toFixed(1);
  const seen = await q(`window.__gapOn = null; const g = window.__gaps.slice(1).sort((a, b) => a - b), n = g.length;
    return { moved: Math.round((${find}).scrollTop), frames: n, p95: +g[Math.floor(n * 0.95)].toFixed(1), worst: +g[n - 1].toFixed(1), slow: g.filter((x) => x > 34).length };`);
  return { ...seen, busy };
}

/** เลื่อนต่อเนื่องแล้วนับภาพที่ขึ้นจอจริงต่อวินาที หน้านิ่งสนิทของเครื่องนี้ได้ 57 · หมุนล้อทีละคลิกนับแบบนี้ไม่ได้ จอว่างระหว่างคลิกเอง */
async function fps(find, speed) {
  const at = await q(`const el = ${find}; if (!el) return null; el.scrollTop = 0; const b = el.getBoundingClientRect();
    return { x: Math.round(b.left + b.width * 0.6), y: Math.round(b.top + b.height * 0.6), max: el.scrollHeight - el.clientHeight };`);
  if (!at || at.max < 300) return null;
  await sleep(500);
  const events = [],
    done = new Promise((ok) => c.on("Tracing.tracingComplete", ok));
  c.on("Tracing.dataCollected", (p) => events.push(...p.value));
  await c.send("Tracing.start", { categories: "viz", transferMode: "ReportEvents" });
  const yDistance = -Math.min(speed * 1.5, at.max - 50);
  await c.send("Input.synthesizeScrollGesture", { x: at.x, y: at.y, yDistance, speed, gestureSourceType: "mouse" });
  await c.send("Tracing.end");
  await done;
  const t = events.filter((e) => e.name === "Display::DrawAndSwap").map((e) => e.ts / 1e6);
  return Math.round(t.length / (Math.max(...t) - Math.min(...t)));
}

const PAGE = `[...document.querySelectorAll("[data-settings]")].flatMap((e) => { const a = []; for (let p = e; p; p = p.parentElement) a.push(p); return a; }).find((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY))`;
const out = {};
// โหมดพัฒนาอาจโหลดหน้าใหม่ระหว่างนี้ กดซ้ำจนหัวข้อตั้งค่าขึ้นจริง
for (let i = 0; i < 30 && !(await q(`return document.querySelectorAll("[data-setnav]").length > 5;`)); i++) {
  await q(
    `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")?.click();`,
  );
  await sleep(700);
}
await q(`document.querySelector('[data-nav="settings"]')?.click();`);
await sleep(900);
const names = await q(`return [...document.querySelectorAll("[data-setnav]")].map((b) => b.textContent.trim());`);
const nav = (name) =>
  `[...document.querySelectorAll("[data-setnav]")].find((b) => b.textContent.trim() === ${JSON.stringify(name)})`;

if (only !== "tree") {
  // เตรียมหัวข้อล่วงหน้าของหน้าตั้งค่าเสร็จก่อน จะได้วัดแบบที่ใช้ทุกวัน
  await sleep(4000);
  const rows = [];
  for (const name of names) {
    const a = await press(nav(name));
    await sleep(350);
    const roll = await wheel(PAGE, 20);
    rows.push({ name, ...a, ...roll });
  }
  out.nav = rows;
  console.table(rows);
}
if (only !== "nav") {
  await press(nav("บรรทัดโค้ด"));
  await sleep(500);
  const side = await press(`[...document.querySelectorAll("[data-lines-side] button")].at(-1)`);
  await sleep(1500);
  const box = `document.querySelector("[data-tree-list]")`;
  await press(`document.querySelector("[data-tree-closeall]:not(:disabled)")`);
  await sleep(300);
  const open = await press(`document.querySelector("[data-tree-openall]")`);
  await sleep(600);
  const rows = await q(`return ${box}.firstElementChild.offsetHeight / 25;`);
  // สองความเร็ว · human หมุนล้อเร็วแบบคน 30 คลิกต่อวินาที · fling เร็วกว่าคนราวสี่เท่า ไว้ดูว่าเหลือแรงเท่าไหร่
  const human = await wheel(box, 60, 120, 33),
    fling = await wheel(box),
    shown = { 1500: await fps(box, 1500), 3000: await fps(box, 3000), 6000: await fps(box, 6000) };
  const pick = await press(`document.querySelectorAll("[data-tree-row] .ft-dir")[3]`);
  await sleep(300);
  out.tree = { side, open, rows, human, fling, shown, foldOne: pick };
  console.log(JSON.stringify(out.tree, null, 1));
}
const save = arg("save");
if (save) writeFileSync(save, JSON.stringify(out, null, 1));
c.close();
