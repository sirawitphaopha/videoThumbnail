// ตัวตรวจงานเก็บ AUDIT 99 ข้อ (BUGS ข้อ 161 · docs/PLAN-2026-11-27-AUDIT.md · รายงาน docs/REPORT-2026-11-27-AUDIT-99ข้อ.md)
// เปิดหน้าจอจริงในระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ด้วย Playwright ไม่ต้องเปิดโปรแกรม ไม่ขึ้นจอ ใช้ได้บนเครื่องคลาวด์
// ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
// node scripts/check-audit161.mjs           ตรวจทุกข้อ
// node scripts/check-audit161.mjs 37 38     ตรวจเฉพาะข้อที่บอก (เลขข้อใน AUDIT)
// SHOTS=<โฟลเดอร์> ถ่ายภาพหน้าจอท้ายแต่ละข้อไว้ดูด้วยตา (ข้อ-<เลข>.png)
// ตรรกะล้วนตรวจด้วยการ import ไฟล์ ts ผ่าน vite ในหน้า (`await import("/src/...")`) ไม่ต้องคอมไพล์เอง
// แบ่งเป็นส่วนในโฟลเดอร์ check-audit161/ (BUGS ข้อ 936) helpers · sets-1-2 · sets-3-4 · sets-5-6 · sets-7-8 · sets-9-10 · sets-11-15
import { T, URL, createRequire, spawn, up, wait } from "./check-audit161/helpers.mjs";
import "./check-audit161/sets-11-15.mjs";

// ---------------------------------------------------------------- ตัวรัน
const want = process.argv.slice(2).map(Number).filter(Boolean);
const ids = Object.keys(T)
  .map(Number)
  .filter((n) => !want.length || want.includes(n))
  .sort((a, b) => a - b);
let pass = 0,
  fail = 0;
const check = (name, ok, detail) => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✅" : "❌"} ${name}${ok ? "" : `  →  ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`,
  );
};
let vite = null;
if (!(await up())) {
  vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420", "--strictPort"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const b = await chromium.launch();
try {
  for (const n of ids) {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(URL);
    await p.waitForSelector("[data-navbar]");
    await wait(p, 1500);
    // ตัวเดิมของคำสั่งที่สลับ เรียกจากตัวสลับได้ (window.__fxOverBase)
    await p.evaluate(() => {
      window.__fxOverBase = new Proxy(
        {},
        {
          get: (_, c) => (a) => {
            const o = window.__fxOver;
            window.__fxOver = undefined;
            const r = window.__TAURI_INTERNALS__.invoke(c, a);
            window.__fxOver = o;
            return r;
          },
        },
      );
    });
    try {
      await T[n](p, check);
    } catch (e) {
      check(`${n} ตรวจจบไม่ได้`, false, e.message.split("\n")[0]);
    }
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ข้อ-${n}.png` }).catch(() => {});
    if (errs.length) check(`${n} ไม่มีข้อผิดพลาดในหน้า`, false, errs.join(" | "));
    await p.close();
  }
} finally {
  await b.close();
  vite?.kill();
}
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
