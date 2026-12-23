// กดชื่อช่องแล้วคู่มือต้องเลื่อนไปหยุดตรงหัวข้อนั้น (BUGS ข้อ 1096) · ระบบจำลอง ต้องมี vite พอร์ต 1420
// node scripts/check-guide-jump.mjs [--red]  ตัวหลังทำให้หน้าเลื่อนครั้งเดียวแบบเดิม ข้อหยุดตรงต้องแดง
import "./lib/browsers.mjs";
import { chromium } from "playwright";

const RED = process.argv.includes("--red");
/** ระยะใต้ขอบบนที่เว้นให้หัวหน้าที่ลอยอยู่ ตรงกับ holdRow ในหน้า */
const GAP = 44,
  PLACES = [0.02, 0.2, 0.45, 0.7, 0.9, 0.99];
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : "  " + JSON.stringify(got)}`);
};

const b = await chromium.launch();
/** แท็บละหัวข้อ เปิดใหม่ทุกครั้ง แถวไกลจึงยังไม่เคยวาด */
async function jump(place) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  if (RED)
    await p.route("**/src/lib/nearRows.ts*", async (r) => {
      const from = await r.fetch(),
        body = (await from.text()).replace(/STILL_MS = 400/, "STILL_MS = -1");
      await r.fulfill({ response: from, body });
    });
  await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
  await p.click('[data-nav="miguide"]');
  await p.click('[data-miguide] [data-wg="x265"]');
  const keys = await p.$$eval("[data-miguide] [data-wk]", (a) => a.map((x) => x.dataset.wk)),
    key = keys[Math.floor(keys.length * place)];
  const at = () =>
    p.evaluate((k) => {
      const s = document.querySelector("[data-miguide]"),
        e = [...s.querySelectorAll("[data-wk]")].find((x) => x.dataset.wk === k),
        r = e.getBoundingClientRect(),
        box = s.getBoundingClientRect();
      return {
        top: Math.round(r.top - box.top),
        end: s.scrollTop + s.clientHeight >= s.scrollHeight - 2,
        seen: r.top >= box.top && r.bottom <= box.bottom + 1,
        flash: e.hasAttribute("data-flash"),
        drawn: !!e.firstElementChild,
        pos: s.scrollTop,
      };
    }, key);
  await p.evaluate(async (k) => {
    const { askWiki } = await import("/src/lib/miWiki/index.ts");
    askWiki({ group: "x265", k, now: {}, file: "" });
  }, key);
  await p.waitForTimeout(1200);
  const got = await at();
  // หมุนล้อเองแล้วหน้าต้องไม่ดึงกลับ
  await p.mouse.move(800, 400);
  await p.mouse.wheel(0, -300);
  await p.waitForTimeout(700);
  const after = await at();
  await p.close();
  return { key, count: keys.length, ...got, moved: got.pos - after.pos };
}
const all = await Promise.all(PLACES.map(jump));
await b.close();
check("หมวด x265 ยาวพอที่จะวาดเฉพาะแถวใกล้จอ", all[0].count > 100, all[0].count);
for (const x of all) {
  check(`${x.key} หยุดใต้ขอบบน ${GAP} จุด หรือเห็นเต็มเมื่อสุดหน้า`, x.end ? x.seen : Math.abs(x.top - GAP) <= 1, x);
  check(`${x.key} มีข้อความแล้วและสว่างวาบ`, x.drawn && x.flash, x);
  check(`${x.key} หมุนล้อขึ้นแล้วไม่โดนดึงกลับ`, x.moved > 100, x);
}
console.log(bad ? `ไม่ผ่าน ${bad} ข้อ` : "ผ่านครบ");
process.exit(bad ? 1 : 0);
