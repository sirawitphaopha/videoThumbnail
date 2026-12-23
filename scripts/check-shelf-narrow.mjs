// ชั้นวางตอนหน้าต่างแคบ (BUGS ข้อ 1067) ปลดล็อกขนาดแล้วย่อได้ถึง 1,024 × 640 · ระบบจำลอง ต้องมี vite พอร์ต 1420
// ① ปุ่มกรองที่มาของปก ตัวหนังสือไม่ชนปุ่มข้างกัน แคบแล้วเป็นดรอปดาวน์ที่เลือกได้จริง ② แถบล่าง จำนวนเรื่องไม่ทับความหมายเครื่องหมาย
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const OUT = "test-media/ผลเทส/check-shelf-narrow";
mkdirSync(OUT, { recursive: true });
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : "  · " + JSON.stringify(info)}`);
};
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
await p.waitForSelector(".shelffilterbox");
await p.waitForTimeout(800);
const look = () =>
  p.evaluate(() => {
    const textBox = (e) => {
      const g = document.createRange();
      g.selectNodeContents(e);
      return g.getBoundingClientRect();
    };
    const tabs = [...document.querySelectorAll("[data-shelf-tab]")].filter((e) => e.offsetWidth),
      t = tabs.map(textBox),
      left = textBox(document.querySelector(".statusbar .sbleft")),
      legend = [...document.querySelectorAll(".statusbar .legend > span")].map((e) => e.getBoundingClientRect());
    return {
      tabs: tabs.length,
      hit: t.slice(1).filter((r, i) => r.left < t[i].right + 2).length,
      dd: !!document.querySelector("[data-shelf-filter-dd]")?.offsetWidth,
      bar: Math.round(Math.min(...legend.map((r) => r.left)) - left.right),
      cut: legend.some((r) => r.right > innerWidth),
    };
  });
for (const [w, h] of [
  [1024, 640],
  [1100, 700],
  [1160, 700],
  [1240, 760],
  [1280, 800],
  [1600, 900],
]) {
  await p.setViewportSize({ width: w, height: h });
  await p.waitForTimeout(250);
  const s = await look();
  check(`กว้าง ${w} ปุ่มกรองไม่ทับกัน มีอย่างใดอย่างหนึ่ง ปุ่มหรือดรอปดาวน์`, s.hit === 0 && s.dd === (s.tabs === 0), s);
  check(`กว้าง ${w} แถบล่างไม่ทับกันและไม่ล้นขวา`, s.bar >= 8 && !s.cut, s);
  if (w >= 1280) check(`กว้าง ${w} ยังเป็นปุ่มแบบเดิม`, s.tabs === 4 && !s.dd, s);
  await p.screenshot({ path: `${OUT}/${w}.png` });
}
await p.setViewportSize({ width: 1024, height: 640 });
await p.waitForTimeout(250);
const count = () => p.evaluate(() => document.querySelector(".statusbar .sbleft").textContent.trim());
const all = await count();
await p.click("[data-shelf-filter-dd] button.dd");
await p.waitForTimeout(200);
await p.screenshot({ path: `${OUT}/กางดรอปดาวน์.png` });
await p.click('[role="option"]:has-text("ยังไม่มีปก")');
await p.waitForTimeout(300);
const some = await count();
check("เลือกในดรอปดาวน์แล้วชั้นกรองตาม", all !== some && /เจอ \d+ จาก/.test(some), { all, some });
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ภาพ ${OUT}`);
process.exit(fail ? 1 : 0);
