// ตัวตรวจในโปรแกรมจริง ของที่ทำให้หน้าตั้งค่ากับผังไฟล์ลื่น (BUGS ข้อ 1278) · ตัวเลขก่อนหลังวัดด้วย measure-settings.mjs
//   แถวปุ่มผังไฟล์ตรึงอยู่ใต้แถบหัวข้อ · แถวผังถูกใช้ซ้ำ · ใส่ของชิ้นเดียวแล้วไม่คิดสไตล์ทั้งโปรแกรม · การ์ดปกวาดเฉพาะใกล้จอ · แถบเลื่อนรู้ว่ามีหน้าต่างซ้อน
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-settings-smooth-live.mjs · อ่านอย่างเดียว ไม่แตะข้อมูล
import { readFileSync, readdirSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

let ok = 0,
  all = 0;
const check = (name, pass, got) => {
  all++;
  if (pass) ok++;
  console.log(`${pass ? "✅" : "❌"} ${name} · ${JSON.stringify(got)}`);
};

const css = readdirSync("src/styles", { recursive: true })
  .filter((f) => String(f).endsWith(".css"))
  .flatMap((f) =>
    [
      ...readFileSync(`src/styles/${f}`, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/(?::root|html)[^\s{,]*:has\(/g),
    ].map(() => String(f)),
  );
check("ไม่มีกฎสไตล์ที่ใช้ :has กับ :root", css.length === 0, css);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const LIST = `document.querySelector("[data-tree-list]")`;
const PAGE = `(() => { for (let p = document.querySelector("[data-settings]"); p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p; })()`;
const sec = async (id) => {
  await q(`document.querySelector('[data-setnav="${id}"]').click();`);
  await sleep(900);
};
await q(
  `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.dataset.nav === "settings" || x.textContent.trim().startsWith("ตั้งค่า"))?.click();`,
);
await sleep(700);
await sec("lines");
await q(`[...document.querySelectorAll("[data-lines-side] button")].at(-1).click();`);
for (let i = 0; i < 30 && !(await q(`return !!${LIST};`)); i++) await sleep(200);
await q(`document.querySelector("[data-tree-openall]").click();`);
await sleep(700);

const head = () =>
  q(`const pg = ${PAGE}; pg.scrollTop = 9999; await new Promise((r) => setTimeout(r, 200));
    const b = (s) => document.querySelector(s).getBoundingClientRect(), under = b("h3.lst-hbar").bottom, bar = b(".tree-bar");
    const hit = document.elementFromPoint(bar.left + 20, bar.top + bar.height / 2);
    const r = { moved: pg.scrollTop, gap: Math.round(bar.top - under), seen: !!hit?.closest(".tree-bar") }; pg.scrollTop = 0; return r;`);
const now = await head();
check("ผังไฟล์พอดีหน้าต่าง หน้าไม่เลื่อน แถวปุ่มอยู่ใต้แถบหัวข้อ", now.moved === 0 && now.gap >= 0 && now.seen, now);
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
await sleep(500);
const low = await head();
await c.send("Emulation.clearDeviceMetricsOverride");
await sleep(400);
check("หน้าต่างเตี้ยจนหน้าเลื่อนได้ แถวปุ่มยังตรึงให้เห็น", low.moved > 20 && low.gap >= 0 && low.seen, low);

const reuse =
  await q(`const el = ${LIST}, wait = (ms) => new Promise((r) => setTimeout(r, ms)); el.scrollTop = 2000; await wait(400);
  const rows = () => [...el.querySelectorAll(".ft-row")], old = new Set(rows());
  for (let i = 0; i < 6; i++) { el.scrollTop += 700; await wait(60); } await wait(200);
  const b = el.getBoundingClientRect(), tops = rows().map((r) => r.getBoundingClientRect());
  return { rows: rows().length, kept: rows().filter((r) => old.has(r)).length, full: tops.some((t) => t.top <= b.top) && tops.some((t) => t.bottom >= b.bottom - 25), all: Math.round(el.firstElementChild.offsetHeight / 25) };`);
check("เลื่อนผังแล้วแถวเดิมถูกใช้ซ้ำ จอไม่มีช่องว่าง", reuse.all > 2000 && reuse.kept === reuse.rows && reuse.full, reuse);

const cost = await q(`const p = ${LIST}.firstElementChild, d = document.createElement("div"), a = [];
  for (let i = 0; i < 15; i++) { const t = performance.now(); p.append(d); getComputedStyle(d).color; d.remove(); getComputedStyle(p).color; a.push(performance.now() - t); }
  return +a.sort((x, y) => x - y)[3].toFixed(1);`);
check("ใส่ของหนึ่งชิ้นคิดสไตล์ไม่เกิน 12 ms (เดิม 39)", cost < 12, cost);

const solid = await q(
  `const s = getComputedStyle(${LIST}), m = s.backgroundColor.match(/[\\d.]+/g).map(Number); return { alpha: m[3] ?? 1, layer: s.willChange };`,
);
check("รายการผังมีพื้นทึบ เบราว์เซอร์เลื่อนทั้งชั้นได้ ไม่วาดใหม่ทุกครั้ง", solid.alpha === 1 && solid.layer === "auto", solid);

const bar =
  await q(`const el = ${LIST}, wait = (ms) => new Promise((r) => setTimeout(r, ms)), bars = () => [...document.querySelectorAll(".ovthumb")].filter((x) => x.style.opacity === "1").length;
  const wheel = () => el.dispatchEvent(new WheelEvent("wheel", { bubbles: true })); 
  wheel(); el.scrollTop = 500; await wait(80); const open = bars();
  const d = document.createElement("div"); d.setAttribute("role", "dialog"); document.body.append(d); await wait(2200);
  wheel(); el.scrollTop = 900; await wait(80); const behind = bars(); d.remove();
  wheel(); el.scrollTop = 1300; await wait(80); return { open, behind, after: bars() };`);
check("แถบเลื่อนขึ้นตอนเลื่อน มีหน้าต่างซ้อนแล้วไม่ขึ้น ปิดแล้วขึ้นอีก", bar.open === 1 && bar.behind === 0 && bar.after === 1, bar);

await sec("adultCovers");
const covers = await q(`const g = document.querySelector("[data-jcov-review] .jcov-grid"); if (!g) return null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), pg = ${PAGE}; pg.scrollTop = pg.scrollHeight / 2; await wait(900);
  const v = pg.getBoundingClientRect(), blank = [...g.querySelectorAll(":scope > [data-far]")].filter((x) => { const b = x.getBoundingClientRect(); return b.bottom > v.top + 80 && b.top < v.bottom; }).length;
  const r = { all: g.children.length, drawn: g.querySelectorAll(":scope > .jcov-card").length, blank }; pg.scrollTop = 0; return r;`);
if (covers && covers.all > 40)
  check("การ์ดปกวาดเฉพาะใบใกล้จอ ใบที่เห็นไม่ว่าง", covers.drawn < 40 && covers.drawn > 0 && covers.blank === 0, covers);
else console.log("ข้าม การ์ดปก คลังนี้มีไม่ถึง 40 เรื่อง");

console.log(`\nผ่าน ${ok} จาก ${all}`);
c.close();
process.exitCode = ok === all ? 0 : 1;
