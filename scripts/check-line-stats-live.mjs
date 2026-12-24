// ข้อตรวจการนับบรรทัดแบบเรียลไทม์ในโหมดพัฒนา (BUGS ข้อ 165) เรียกจาก node scripts/check-line-stats.mjs --live
// ① ตัวจัดจังหวะ รอให้นิ่งแล้วนับครั้งเดียว กำลังนับแล้วมีเปลี่ยนอีกนับซ้ำหนึ่งรอบ
// ② กติกาว่าไฟล์ไหนปลุกให้นับ (ไฟล์ผลของตัวนับเองต้องไม่ปลุก ไม่งั้นนับวนไม่จบ)
// ③ เปิด vite พอร์ต 1421 ของตัวเอง (ไม่ชนเซิร์ฟเวอร์ 1420 ที่เปิดค้าง) เปิดหัวข้อบรรทัดโค้ดในระบบจำลอง
//    สร้างไฟล์ชั่วคราว src/__live_line_check.ts แล้วแถวตอนนี้ต้องขยับเองโดยหน้าไม่โหลดใหม่ ลบไฟล์แล้วต้องกลับเท่าเดิม
//    แตะเวลาไฟล์ประวัติ git (.git/logs/HEAD) แทนการ commit จริง แล้วตัวนับต้องนับใหม่
import { spawn, spawnSync } from "child_process";
import { createRequire } from "module";
import { readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { counts, makeScheduler } from "./lib/live-line-stats.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";

export async function liveChecks(check) {
  // ① ตัวจัดจังหวะ
  let runs = 0;
  const s1 = makeScheduler(async () => {
    runs++;
    await sleep(150);
  }, 100);
  for (let i = 0; i < 5; i++) {
    s1.poke();
    await sleep(20);
  }
  await sleep(500);
  check("165 แก้ติดกันห้าครั้งในช่วงสั้น นับครั้งเดียว", runs === 1, String(runs));
  runs = 0;
  s1.poke();
  await sleep(130);
  s1.poke();
  await sleep(700);
  check("165 กำลังนับอยู่แล้วมีเปลี่ยนอีก นับซ้ำอีกหนึ่งรอบหลังจบ ไม่ซ้อนกัน", runs === 2, String(runs));
  s1.stop();

  // ② ไฟล์ไหนปลุกให้นับ
  const want = {
    "src/a.tsx": true,
    "src/styles/x.css": true,
    "src-tauri/src/lib.rs": true,
    "scripts/check-x.mjs": true,
    "README.md": true,
    "vite.config.ts": true,
    "docs/BUGS.md": true,
    "src/generated/lineStats.json": false,
    "docs/report-2026-11-09/a.png": true,
    "public/models/a.obj": true,
    ".claude/skills/web-craft/SKILL.md": false,
    "node_modules/a/b.js": false,
    ".git/logs/HEAD": false,
    "src-tauri/target/debug/x.rs": false,
    "package.json": true,
  };
  const bad = Object.entries(want)
    .filter(([p, w]) => counts(p) !== w)
    .map(([p, w]) => `${p} ได้ ${counts(p)} ควรเป็น ${w}`);
  check(`165 กติกาไฟล์ที่ปลุกให้นับ ${Object.keys(want).length} ตัวอย่าง ไฟล์ผลของตัวนับเองไม่ปลุก`, !bad.length, bad.join(" | "));

  // ③ ของจริงผ่าน vite dev
  const PORT = 1421,
    URL = `http://127.0.0.1:${PORT}/docs/mockups/theme-live-app.html`;
  const OUT = join(ROOT, "src/generated/lineStats.json"),
    TMP = join(ROOT, "src/__live_line_check.ts"),
    GITLOG = join(ROOT, ".git/logs/HEAD");
  const gen = () => {
    try {
      return JSON.parse(readFileSync(OUT, "utf8").replace(/\r\n/g, "\n")).generated;
    } catch {
      return null;
    }
  };
  const up = async () => {
    try {
      return (await fetch(URL)).ok;
    } catch {
      return false;
    }
  };
  // เซิร์ฟเวอร์ค้างจากรอบก่อนจะตอบแทนตัวใหม่ ผลที่ได้เป็นของโค้ดเก่า
  const stale = await up();
  check(`165 พอร์ต ${PORT} ว่างก่อนเริ่ม ไม่มีเซิร์ฟเวอร์ค้าง`, !stale);
  if (stale) return;
  const vite = spawn(
    process.platform === "win32" ? "npx.cmd" : "npx",
    // เซิร์ฟเวอร์ 1420 เปิดอยู่แล้ว Vite กันไม่ให้เปิดตัวที่สองของโปรเจกต์เดียวกัน ตัวนี้ตั้งใจเปิดแยก
    ["vite", "--port", String(PORT), "--strictPort", "--bypass-lock"],
    { cwd: ROOT, stdio: "ignore", shell: process.platform === "win32", windowsHide: true },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await sleep(500);
  const { chromium } = createRequire(import.meta.url)("playwright");
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(URL);
    await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
    await p.waitForTimeout(2200);
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        .click(),
    );
    await p.waitForSelector("[data-setnav=lines]");
    await p.click("[data-setnav=lines]");
    await p.waitForSelector("[data-lines-row=now]");
    await p.evaluate(() => {
      window.__liveMark = 1;
    });
    const row = () => p.evaluate(() => document.querySelector("[data-lines-row=now]")?.textContent ?? "");
    const waitChange = async (from, ms = 30000) => {
      const t = Date.now();
      while (Date.now() - t < ms) {
        const r = await row();
        if (r && r !== from) return r;
        await sleep(300);
      }
      return from;
    };
    const before = await row();
    writeFileSync(TMP, Array.from({ length: 60 }, (_, i) => `export const liveLine${i} = ${i};`).join("\n") + "\n");
    const after = await waitChange(before);
    const kept = await p.evaluate(() => window.__liveMark === 1);
    check(
      "165 สร้างไฟล์โค้ดใหม่ 60 บรรทัด แถวตอนนี้ในหัวข้อบรรทัดโค้ดขยับเองภายใน 30 วินาที",
      after !== before,
      JSON.stringify({ before: before.slice(0, 60), after: after.slice(0, 60) }),
    );
    check("165 ตัวเลขขยับโดยหน้าไม่โหลดใหม่ (ค่าที่ตั้งไว้ในหน้ายังอยู่)", kept, "");
    rmSync(TMP, { force: true });
    const back = await waitChange(after);
    check(
      "165 ลบไฟล์ชั่วคราวแล้ว แถวตอนนี้กลับเท่าก่อนสร้าง",
      back === before,
      JSON.stringify({ before: before.slice(0, 60), back: back.slice(0, 60) }),
    );
    // นิ่งแล้วไม่นับวน · เซิร์ฟเวอร์ที่เปิดค้างอีกตัวนับตามหลังได้หนึ่งรอบ จึงรอจนไฟล์ผลไม่เปลี่ยนสิบวินาทีติด นับวนจริงไม่มีวันนิ่งนานเท่านี้
    let g1 = gen(),
      still = 0;
    for (let i = 0; i < 60 && still < 10; i++) {
      await sleep(1000);
      const g = gen();
      still = g === g1 ? still + 1 : 0;
      g1 = g;
    }
    check("165 นับเสร็จแล้วนิ่งสิบวินาที ไม่นับวนเพราะไฟล์ผลของตัวเอง", still >= 10, `นิ่ง ${still} วินาที`);
    // ประวัติ git เปลี่ยน (แตะเวลาแทน commit จริง)
    const st = statSync(GITLOG);
    const t2 = new Date(Date.now() + 2000);
    utimesSync(GITLOG, t2, t2);
    let g2 = g1;
    for (let i = 0; i < 100 && g2 === g1; i++) {
      await sleep(300);
      g2 = gen();
    }
    utimesSync(GITLOG, st.atime, st.mtime);
    check("165 ประวัติ git เปลี่ยน (commit ย้อน สลับกิ่ง) ตัวนับนับใหม่เอง", g2 !== g1, `${g1} → ${g2}`);
  } finally {
    rmSync(TMP, { force: true });
    await b.close();
    // บน Windows kill ปิดแค่เปลือกคำสั่ง ตัวเซิร์ฟเวอร์ค้าง ต้องปิดทั้งสาย
    if (process.platform === "win32")
      spawnSync("taskkill", ["/PID", String(vite.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    else vite.kill();
  }
}
