// หน้าเทียบข้อมูลจากเว็บ กับหน้าต่างเทียบของเรื่องเดียว (BUGS ข้อ 987.5 987.6 · pages/settings/sites · components/sites · lib/siteCompare.ts)
// ระบบจำลอง theme-live-app.html ด้วยหนังสมมติ 80 เรื่อง ไม่ใช้ข้อมูลคลังจริง · ต้องมี vite พอร์ต 1420 (ตั้ง BASE เปลี่ยนที่อยู่ได้)
// ตรวจ ตัวกรอง ค้นหา เรียง ภาพรวมกับทีละช่อง เว็บอื่น csv · เลื่อนแล้วไม่มีแถวว่าง · เลือกค่า บันทึก ดึงใหม่ เปิดเว็บจริง
//   · หน้าเว็บที่เก็บไว้ไม่มีสคริปต์หรือลิงก์ออกเน็ต ลบได้ · ปุ่มไม่ขยับตอนข้อความเปลี่ยน · จอ 2K · เมนูคลิกขวา · ภาพลงโฟลเดอร์ที่ส่งมาทาง SHOT
// ทุกข้อลองทำโค้ดให้พังแล้วฟ้องจริง 22 ธ.ค. 2569 · หนังสมมติกับคำสั่งแทนฝั่ง Rust อยู่ check-jav-sites/fixture.mjs · ข้อตรวจอยู่ table.mjs dialog.mjs save.mjs
import { chromium } from "playwright";
import { dialogCovers, dialogPages } from "./check-jav-sites/dialog.mjs";
import { fixture, mock } from "./check-jav-sites/fixture.mjs";
import { saving } from "./check-jav-sites/save.mjs";
import { tableFind, tableLook } from "./check-jav-sites/table.mjs";
import { nameTags } from "./check-jav-sites/tags.mjs";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = process.env.BASE ?? "http://127.0.0.1:1420";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info === "" ? "" : "  " + JSON.stringify(info)}`);
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const outside = [];
p.on("request", (r) => /x\.test/.test(r.url()) && outside.push(r.url()));
const crash = [];
p.on("pageerror", (e) => crash.push(String(e).slice(0, 200)));
await p.addInitScript(mock, fixture());
p.setDefaultTimeout(8000);
await p.goto(BASE + "/docs/mockups/theme-live-app.html");
await p.waitForSelector('button.nav[aria-label="ตั้งค่า"]', { timeout: 40000 });
await p.waitForTimeout(1200);
const E = (f, a) => p.evaluate(f, a);
const codes = () => E(() => [...document.querySelectorAll("[data-site-row]")].map((x) => x.dataset.siteRow));
const keep = (k) =>
  E((k) => Number(document.querySelector(`[data-site-keep="${k}"]`)?.textContent.match(/\((\d+)\)/)?.[1]), k);
const shot = (n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);

await p.click('button.nav[aria-label="ตั้งค่า"]');
await p.click('[data-setnav="sites"]');
await p.waitForSelector("[data-sites-table]");
await p.waitForTimeout(400);
await shot("1-ภาพรวม");

const t = { p, check, E, codes, keep, shot, outside };
// ① ตารางรวม
await tableLook(t);
await tableFind(t);
await nameTags(t);
// ② หน้าต่างเทียบ
const at0 = await dialogCovers(t);
await dialogPages(t);
await saving(t, at0);

// ③ เปิดจากเมนูคลิกขวาในคลังหนังผู้ใหญ่
const base = await E(() => window.__TAURI_INTERNALS__.invoke("get_settings"));
base.settings.adultFolders = ["D:\\หนัง"];
await p.addInitScript((s) => (window.__fxOver.get_settings = () => s), base);
await p.reload();
await p.waitForSelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]');
await p.waitForTimeout(1500);
const menu = async (nav) => {
  await p.click(`button.nav[aria-label="${nav}"]`);
  await p.waitForTimeout(700);
  await p.click('[data-mid="m0"]:visible', { button: "right" });
  await p.waitForTimeout(300);
  return p.$('[data-moviemenu] >> text="เทียบข้อมูลจากทุกเว็บ"');
};
const item = await menu("คลังหนังผู้ใหญ่");
if (item) await item.click();
await p.waitForTimeout(400);
check(
  "คลิกขวาที่หนังในคลังหนังผู้ใหญ่ เปิดหน้าต่างเทียบของเรื่องนั้น",
  (await E(() => document.querySelector("[data-site-dialog]")?.dataset.siteDialog)) === "TEST-001",
);
check("ไม่มีข้อผิดพลาดบนหน้า", crash.length === 0, crash);

await b.close();
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
