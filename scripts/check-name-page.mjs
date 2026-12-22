// ตัวตรวจหน้าอธิบายชื่อ Medikammer ในหน้าตั้งค่า กับชื่อใหม่บนแถบชื่อและเมนูซ้าย (BUGS ข้อ 297 298)
// ใช้ระบบจำลองหน้าโปรแกรมบนเว็บ (theme-live-app.html) ผ่าน Playwright ไม่มีหน้าต่าง ไม่ขึ้นจอ รันได้ทุกเวลา
// node scripts/check-name-page.mjs · ต้องมี vite ที่พอร์ต 1420 หรือให้สคริปต์เปิดเอง
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { nameCard } from "./check-name-page/part-1.mjs";
import { nameFonts } from "./check-name-page/part-2.mjs";
import { thanksAndFolders } from "./check-name-page/part-3.mjs";
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = createRequire(import.meta.url)("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const results = [];
const check = (name, ok, info = "") => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${info ? " · " + info : ""}`);
};
const browser = await chromium.launch();
try {
  for (const [w, h] of [
    [1280, 800],
    [1920, 1032],
  ]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: h }, locale: "th-TH" })).newPage();
    await p.goto(URL);
    await p.waitForSelector("[data-navbar]");
    await p.evaluate(() => document.fonts.ready);
    await nameCard(p, check, w, h);
    await nameFonts(p, check, w, h);
    await thanksAndFolders(p, check, w, h);
  }
} finally {
  await browser.close();
  vite?.kill();
}
const pass = results.filter(Boolean).length;
console.log(`ผ่าน ${pass} จาก ${results.length}`);
process.exit(pass === results.length ? 0 : 1);
