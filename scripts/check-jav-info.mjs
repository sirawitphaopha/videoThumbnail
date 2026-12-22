// หัวการ์ดข้อมูลในหน้ารายละเอียดหนังผู้ใหญ่ (BUGS ข้อ 1040 1042 · pages/shelf/JavInfoHead.tsx JavActressChips.tsx components/kanji/NameKanji.tsx)
// กดส่วนข้อมูลแล้วเทียบทุกเว็บ เลือกค่าของเว็บอื่น บันทึกแล้วหน้ารายละเอียดเปลี่ยนตาม · กดคันจิใต้ชื่อนักแสดงแล้วดูทีละตัว ไม่ไปโดนตัวกรอง
// ระบบจำลอง theme-live-app.html ด้วยหนังสมมติของ check-jav-sites · ต้องมี vite พอร์ต 1420 (ตั้ง BASE เปลี่ยนที่อยู่ได้) · ภาพลงโฟลเดอร์ที่ส่งมาทาง SHOT
import { chromium } from "playwright";
import { fixture, mock } from "./check-jav-sites/fixture.mjs";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = process.env.BASE ?? "http://127.0.0.1:1420";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info === "" ? "" : "  " + JSON.stringify(info)}`);
};
// หนังเรื่องแรก นักแสดงชื่ออ่านพิเศษหนึ่งตัว · libredmm ให้วันวางขายคนละวัน JavLibrary ให้ชื่ออังกฤษคนละชื่อ
const data = fixture();
data.metas[0].actresses = [
  { name: "Mizutani Kokone", kanji: "水谷心音", romaji: "Mizutani Kokone", kana: "みずたにここね", aliases: [] },
];

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const crash = [];
p.on("pageerror", (e) => crash.push(String(e).slice(0, 200)));
await p.addInitScript(mock, data);
p.setDefaultTimeout(8000);
await p.goto(BASE + "/docs/mockups/theme-live-app.html");
await p.waitForSelector('button.nav[aria-label="ตั้งค่า"]', { timeout: 40000 });
const E = (f, a) => p.evaluate(f, a);
const shot = (n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);
const base = await E(() => window.__TAURI_INTERNALS__.invoke("get_settings"));
base.settings.adultFolders = ["D:\\หนัง"];
await p.addInitScript((s) => (window.__fxOver.get_settings = () => s), base);
await p.reload();
await p.waitForSelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]');
await p.waitForTimeout(1200);
await p.click('button.nav[aria-label="คลังหนังผู้ใหญ่"]');
await p.waitForTimeout(700);
await p.click('[data-mid="m0"]:visible');
await p.waitForSelector("[data-jav-card]:visible");
await p.waitForTimeout(400);
await shot("การ์ดข้อมูล");
const CARD = "[data-jav-card]:visible ";

// ① คันจิใต้ชื่อนักแสดง
const kj = await E(() => {
  const k = [...document.querySelectorAll("[data-jav-chip-kanji]")].find((x) => x.getClientRects().length);
  if (!k) return null;
  const chip = k.closest(".javchip"),
    top = chip.querySelector(".javchip-l1").getBoundingClientRect(),
    r = k.getBoundingClientRect();
  return {
    text: k.textContent,
    inFilter: !!k.closest("[data-jav-chip-act]"),
    left: Math.abs(r.left - top.left),
    below: r.top >= top.bottom - 1,
    cut: k.scrollWidth > k.clientWidth + 1,
    line: getComputedStyle(k).textDecorationLine,
    // เส้นประอยู่ใต้ตัวหนังสือ กล่องต้องมีที่เหลือให้ ไม่งั้นโดนตัดหาย
    room: parseFloat(getComputedStyle(k).paddingBottom),
  };
});
check("ชื่อคันจิอยู่ใต้ชื่อโรมัน ชิดซ้ายตรงกัน ไม่โดนตัด", kj?.text === "水谷心音" && kj.left < 1 && kj.below && !kj.cut, kj);
check("ชื่อคันจิมีเส้นประให้รู้ว่ากดได้ และเส้นไม่โดนตัด", kj?.line === "underline" && kj.room >= 3, kj);
await p.click(CARD + "[data-jav-chip-kj]");
await p.waitForSelector("[data-kj-part] .kj-facts");
const parts = await E(() =>
  [...document.querySelectorAll("[data-kj-part]")].map((x) => x.querySelector(".kj-said").textContent),
);
check(
  "กดคันจิแล้วบอกเสียงทีละตัว ตัวที่อ่านพิเศษบอกตรงตัว",
  parts.join("|") === "ในชื่อนี้อ่าน mizu|ในชื่อนี้อ่าน tani|อ่านพิเศษว่า koko|ในชื่อนี้อ่าน ne",
  parts,
);
const note = await E(() => document.querySelector("[data-kj-name]").closest("[role=dialog]").innerText);
check("บอกว่าชื่อนี้อ่านพิเศษ ไม่บอกว่าชื่อไม่ตรง", /ชื่อนี้อ่านพิเศษ/.test(note) && !/ไม่ตรง|ควรตรวจ/.test(note));
await p.waitForTimeout(400);
await shot("คันจิอ่านพิเศษ");
await p.keyboard.press("Escape");
await p.waitForTimeout(250);
check(
  "กดคันจิไม่ไปกรองนักแสดง",
  (await E(() =>
    [...document.querySelectorAll("[data-jav-chip-act]")]
      .find((x) => x.getClientRects().length)
      .getAttribute("aria-pressed"),
  )) === "false",
);

// ② กดส่วนข้อมูลแล้วเทียบทุกเว็บ
for (const key of ["code", "title"]) {
  await p.click(`${CARD}[data-jav-open-sites="${key}"]`);
  await p.waitForTimeout(350);
  check(
    `กด${key === "code" ? "รหัสกับวันวางขาย" : "ชื่อเรื่อง"} เปิดหน้าต่างเทียบของเรื่องนี้`,
    (await E(() => document.querySelector("[data-site-dialog]")?.dataset.siteDialog)) === "TEST-001",
  );
  if (key === "code") await p.keyboard.press("Escape");
  await p.waitForTimeout(250);
}
const text = () =>
  E(() => [...document.querySelectorAll("[data-jav-card]")].find((x) => x.getClientRects().length).innerText);
const before = await text();
await p.click('[data-site-cell="release|libredmm"]');
await p.click('[data-site-cell="titleEn|JavLibrary"]');
await p.click("[data-site-save]");
await p.waitForTimeout(700);
await p.keyboard.press("Escape");
await p.waitForTimeout(300);
const after = await text();
check(
  "เลือกวันจาก libredmm กับชื่ออังกฤษจาก JavLibrary บันทึกแล้วหน้ารายละเอียดเปลี่ยนตาม",
  /2022-02-22/.test(before) && /2022-02-18/.test(after) && /Own words 1/.test(after) && !/Own words 1/.test(before),
  [before.slice(0, 80), after.slice(0, 80)],
);
check("ไม่มีข้อผิดพลาดบนหน้า", crash.length === 0, crash);

await b.close();
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
