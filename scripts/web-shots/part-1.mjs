// part-1 · ส่วนหนึ่งของ web-shots.mjs บรรทัด 1 ถึง 112 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี เซิร์ฟเวอร์ · ตัวช่วยกด
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { createRequire } from "module";
import { mkdirSync, rmSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { spawn } from "child_process";
import { join } from "path";

// บนคอม Windows เบราว์เซอร์ทดสอบลงไว้ใน node_modules ของโปรเจกต์ (ไดรฟ์ D) ไม่ใช่ที่ตั้งต้นในไดรฟ์ C (BUGS ข้อ 155)
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = createRequire(new globalThis.URL("../web-shots.mjs", import.meta.url).href)("playwright");
const OUT = process.argv[2];
if (!OUT) {
  console.error("ใส่โฟลเดอร์ภาพ เช่น node scripts/web-shots.mjs /tmp/ภาพ");
  process.exit(2);
}
const ONLY = process.argv[3] ? new Set(process.argv[3].split(",")) : null;
const BASE = "http://127.0.0.1:1420";
const URL = `${BASE}/docs/mockups/theme-live-app.html`;
const SIZES = (process.env.SIZES ?? "1280x800,1920x1032").split(",").map((s) => s.split("x").map(Number));
mkdirSync(OUT, { recursive: true });

const MOVIE = "D:\\หนัง\\ดาวเหนือ (2023).mkv";
const SONG = "D:\\เพลง\\เพลงตัวอย่าง.flac";
const SUB_MOVIE = "D:\\หนัง\\ฉากตัด (2024).mkv"; // ข้อมูลตัวอย่างของหน้าแก้ซับ (SE_PATH ใน theme-live-app.html)
const IMG_MOVIE = "D:\\หนัง\\ซับรูปตัวอย่าง (2024).mkv"; // ซับรูป PGS ตัวอย่าง 36 ภาพ (OCR_PATH)

// ---------------------------------------------------------------- เซิร์ฟเวอร์
async function up() {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
}
let vite = null;
if (!(await up())) {
  vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await up())) {
    console.error("เปิด vite ที่พอร์ต 1420 ไม่ขึ้น");
    process.exit(1);
  }
}
// เซิร์ฟเวอร์ที่พอร์ต 1420 ต้องเสิร์ฟโฟลเดอร์นี้ ไม่ใช่โปรเจกต์ชุดอื่นที่เปิดค้าง ไม่งั้นชุดก่อนกับชุดหลังมาจากโค้ดเดียวกัน เทียบผ่านเสมอ (ผู้ช่วยตรวจทานแบ่งไฟล์ขั้น 13.5)
{
  const tok = join(
      fileURLToPath(new globalThis.URL("../web-shots.mjs", import.meta.url).href),
      "../../docs/mockups/web-shots-token.txt",
    ),
    val = String(process.pid) + "-" + Date.now();
  writeFileSync(tok, val);
  const got = await fetch(`${BASE}/docs/mockups/web-shots-token.txt`)
    .then((r) => r.text())
    .catch(() => "");
  rmSync(tok, { force: true });
  if (got.trim() !== val) {
    console.error("เซิร์ฟเวอร์ที่พอร์ต 1420 ไม่ได้เสิร์ฟโฟลเดอร์นี้ ปิดตัวที่เปิดค้างแล้วรันใหม่");
    vite?.kill();
    process.exit(1);
  }
}

// ---------------------------------------------------------------- ตัวช่วยกด
const STILL = `*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`;
/** กดปุ่มที่มองเห็นตัวแรกที่ข้อความตรง (ตัดช่องว่างหัวท้าย) หรือขึ้นต้นด้วยข้อความ */
const clickText = (p, text, sel = "button,[role=tab],a") =>
  p.evaluate(
    ([t, s]) => {
      const vis = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden";
      };
      const all = [...document.querySelectorAll(s)].filter(vis);
      const hit =
        all.find((e) => e.innerText.trim() === t) ??
        all.find((e) => e.innerText.trim().startsWith(t)) ??
        all.find((e) => e.getAttribute("aria-label") === t);
      if (!hit) throw new Error("ไม่เจอปุ่ม " + t);
      hit.click();
    },
    [text, sel],
  );
const click = (p, sel) =>
  p.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) throw new Error("ไม่เจอ " + s);
    e.click();
  }, sel);
const nav = (p, label) =>
  p.evaluate((l) => {
    const b = [...document.querySelectorAll("[data-navbar] button")].find(
      (x) => x.querySelector(".navtxt")?.textContent.trim() === l,
    );
    if (!b) throw new Error("ไม่เจอเมนู " + l);
    b.click();
  }, label);
const drop = (p, path) =>
  p.evaluate((x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }), path);
const call = (p, fn, arg) => p.evaluate(([f, a]) => window[f](a), [fn, arg]);
const waitSel = (p, sel, ms = 15000) => p.waitForSelector(sel, { timeout: ms, state: "attached" });

export {
  createRequire,
  mkdirSync,
  rmSync,
  writeFileSync,
  fileURLToPath,
  spawn,
  join,
  chromium,
  OUT,
  ONLY,
  BASE,
  URL,
  SIZES,
  MOVIE,
  SONG,
  SUB_MOVIE,
  IMG_MOVIE,
  up,
  vite,
  STILL,
  clickText,
  click,
  nav,
  drop,
  call,
  waitSel,
};
