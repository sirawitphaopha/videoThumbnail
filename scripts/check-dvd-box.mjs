// ตรวจหน้าลองกล่องดีวีดีสามมิติ (BUGS ข้อ 1382) หมุน เปิดฝา กลไกบานพับ เล่นจากแผ่น สีตรงกับรูปปก และนิ่งแล้วไม่วาด
// 🔴 ตรวจหน้าลองเท่านั้น ใช้บอกว่าหน้าในโปรแกรมผ่านไม่ได้ ตอนเข้าโปรแกรมต้องมีตัวตรวจในโปรแกรมจริงแยก
// ใช้: node scripts/check-dvd-box.mjs [โฟลเดอร์เก็บภาพ] · เปิด node docs/mockups/dvd-box-serve.mjs ไว้ก่อน
import "./lib/browsers.mjs";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const OUT = process.argv[2];
let bad = 0;
const ok = (pass, name, got = "") => {
  if (!pass) bad++;
  console.log(`${pass ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${got}`}`);
};
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
const wrong = [],
  asked = [];
page.on("pageerror", (e) => wrong.push(e.message));
page.on("console", (m) => ["error", "warning"].includes(m.type()) && wrong.push(m.text()));
page.on("request", (r) => /\.(ts|mp4|mkv|mp3|zip|exe)(\?|$)/.test(r.url()) && asked.push(r.url()));
await page.goto("http://127.0.0.1:1431/docs/mockups/dvd-box.html");
await page.waitForFunction("window.__ready", null, { timeout: 60_000 });
await page.waitForTimeout(900);
const peek = () => page.evaluate(() => window.__dvd.big.peek());
const shot = async (sel, name, n = 0) => {
  if (!OUT) return;
  mkdirSync(OUT, { recursive: true });
  const el = page.locator(sel).nth(n);
  await el.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await el.screenshot({ path: `${OUT}/${name}.png` });
};
const box = await page.locator("#big .cv").boundingBox();
const cx = box.x + box.width / 2,
  cy = box.y + box.height * 0.45;

/* ---------- นิ่งแล้วไม่วาด ---------- */
const still = await peek();
await page.waitForTimeout(700);
ok((await peek()).frames === still.frames, "กล่องนิ่ง ไม่วาดเฟรมเพิ่ม", `${(await peek()).frames - still.frames} เฟรม`);
await shot("#big", "1-ปิด");

/* ---------- ลากหมุน ---------- */
await page.mouse.move(cx, cy);
await page.mouse.down();
await page.mouse.move(cx + 160, cy + 30, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(900);
const spun = await peek();
ok(spun.yaw - still.yaw > 1.2 && spun.open === 0, "ลากแล้วหมุนตาม ไม่เผลอเปิดกล่อง", spun.yaw.toFixed(2));
await page.click('[data-face="back"]');
await page.waitForTimeout(1100);
ok(Math.abs(Math.cos((await peek()).yaw - Math.PI + 0.42) - 1) < 0.001, "ปุ่มปกหลังหันถูกด้าน");
await page.click('[data-face="front"]');
await page.waitForTimeout(1100);

/* ---------- กลไกเปิดฝา ---------- */
await page.mouse.click(cx, cy);
const trail = await page.evaluate(async () => {
  const at = performance.now(),
    out = [];
  while (performance.now() - at < 1700) {
    out.push([performance.now() - at, window.__dvd.big.peek().open]);
    await new Promise(requestAnimationFrame);
  }
  return out;
});
const held = trail.filter(([t]) => t < 110).every(([, o]) => o < 0.08),
  freed = trail.find(([, o]) => o > 0.5)?.[0];
ok(held && freed < 700, "เขี้ยวล็อกฝืนก่อนแล้วดีดออก", `กางเกินครึ่งที่ ${Math.round(freed)} ms`);
ok(trail.at(-1)[1] > 0.99 && trail.every(([, o]) => o <= 1), "กางสุดไม่เลย", trail.at(-1)[1].toFixed(4));
ok((await page.textContent("#open")) === "ปิดกล่อง", "ปุ่มเปลี่ยนเป็นปิดกล่อง");
const flat = await page.evaluate(() => {
  const s = window.__dvd.poses[2];
  s.lidAt(1);
  s.lidAt(0.45);
  return s.peek().open;
});
ok(Math.abs(flat - 0.45) < 1e-6, "ค้างฝาครึ่งทางได้");
await shot("#big", "2-เปิด");
await shot("#four", "3-สี่ท่า");

/* ---------- เล่นจากแผ่น ---------- */
await page.locator("#big").scrollIntoViewIfNeeded();
const b2 = await page.locator("#big .cv").boundingBox();
await page.mouse.click(b2.x + b2.width * 0.59, b2.y + b2.height * 0.42);
await page.waitForTimeout(900);
const up = await peek();
ok(up.lift > 0.5, "กดแผ่น แผ่นลอยขึ้น", up.lift.toFixed(2));
await shot("#big", "4-แผ่นลอย");
await page.waitForTimeout(700);
ok(/LUMI-120/.test(await page.textContent("#note")), "เล่นถูกเรื่อง", await page.textContent("#note"));
await page.click("#open");
await page.waitForTimeout(2600);
const shut = await peek();
ok(shut.open === 0 && shut.lift === 0, "ปิดกล่องแล้วแผ่นกลับเข้าที่");
await page.waitForTimeout(600);
ok((await peek()).frames === shut.frames, "ปิดแล้วนิ่ง ไม่วาดต่อ");

/* ---------- ชั้น ---------- */
for (let i = 0; i < 4; i++) await shot(".shelf", `5-ชั้น-${i + 1}`, i);
const colours = await page.evaluate(() =>
  window.__dvd.shelves.map(({ view }) => {
    const { renderer, scene, camera } = view;
    renderer.render(scene, camera);
    const c = document.createElement("canvas"),
      src = renderer.domElement;
    c.width = src.width;
    c.height = src.height;
    const x = c.getContext("2d");
    x.drawImage(src, 0, 0);
    // ที่ว่างบนสันระหว่างชื่อเรื่องกับชื่อคน ของกล่องในค่ายแรก
    const d = x.getImageData(Math.round(0.153 * c.width) - 1, Math.round(0.262 * c.height), 3, 14).data;
    return [0, 1, 2].map((k) => Math.round(d.reduce((s, v, i) => (i % 4 === k ? s + v : s), 0) / (d.length / 4)));
  }),
);
const want = [24, 50, 70];
colours.forEach((c, i) =>
  ok(
    c.every((v, k) => Math.abs(v - want[k]) <= 14),
    `ชั้นที่ ${i + 1} สีสันใกล้สีในรูปปก`,
    `${c} จาก ${want}`,
  ),
);
const picked = await page.evaluate(() => {
  const r = window.__dvd.shelves.map((s) => {
    const b = s.view.renderer.domElement.getBoundingClientRect();
    return [
      s.pick({ clientX: b.x + b.width * 0.153, clientY: b.y + b.height * 0.2 }),
      s.pick({ clientX: b.x + b.width * 0.9, clientY: b.y + b.height * 0.75 }),
    ];
  });
  return r;
});
ok(
  picked.every(([a, b]) => a !== null && a < 10 && b === null),
  "กดโดนกล่องได้กล่อง กดที่ว่างไม่ได้อะไร",
  JSON.stringify(picked),
);
const bare = await page.evaluate(() =>
  [...document.querySelectorAll(".acts button, .acts label, .pg h2, #four small")]
    // ปุ่มเลือกสีเป็นช่องสีล้วน บอกชื่อสีตอนชี้แทน
    .filter((e) =>
      e.matches(".dvd-case") ? !e.title.startsWith("กล่องสี") : !e.querySelector("svg") || !e.textContent.trim(),
    )
    .map((e) => e.textContent.trim()),
);
ok(!bare.length, "ทุกปุ่ม ทุกหัวข้อ มีทั้งไอคอนและข้อความ", bare.join(", "));
ok(!asked.length, "ไม่ขอไฟล์ที่โปรแกรมดาวน์โหลดดัก", asked[0] ?? "");
ok(!wrong.length, "ไม่มีข้อผิดพลาดหรือคำเตือนในหน้า", wrong[0]?.slice(0, 160) ?? "");
await browser.close();
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exitCode = bad ? 1 : 0;
