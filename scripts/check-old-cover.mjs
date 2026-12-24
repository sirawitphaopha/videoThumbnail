// ตัวตรวจชุดปก MKV AUDIT-2026-12-12 ข้อ 77 ถึง 81 (BUGS ข้อ 482.2 ถึง 482.6)
// ① หน้าจอผ่านระบบจำลอง (docs/mockups/theme-live-app.html) คลิกขวาหนัง MKV ขึ้นข้อ คืนปกเดิม จาง/กดได้ตามรายการ เปิดหน้าต่าง กดคืนแล้วเรียกคำสั่งถูกตัว
// ② ข้อตรวจโค้ด ฝั่ง Rust ที่ cargo test บนเครื่องคลาวด์รันไม่ได้ (ตัวคิดล้วนมีเทสใน cover_plan_tests.rs oldcover_tests.rs snapshots_tests.rs)
// รัน node scripts/check-old-cover.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let pass = 0,
  failN = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else failN++;
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : "  " + info}`);
};

// ---------- ② ข้อตรวจโค้ด
const cover = rd("src-tauri/src/cover/poster/apply_cover.rs");
const apply = rd("src-tauri/src/cover/poster/apply.rs");
const plan = rd("src-tauri/src/cover/poster/cover_plan.rs");
const old = rd("src-tauri/src/cover/poster/oldcover_files.rs");
const pre = rd("src-tauri/src/app/precheck.rs"),
  posterPre = rd("src-tauri/src/cover/poster/precheck.rs");
const lib = rd("src-tauri/src/app/library/mod.rs");
const snap = rd("src-tauri/src/app/library/snapshots.rs");
const run = rd("src/pages/poster/usePosterRun.ts");
const conf = rd("src-tauri/tauri.conf.json");
const libRs = rd("src-tauri/src/commands.rs");
const keepAt = cover.indexOf("(job.keep_old)("),
  propAt = cover.indexOf('run_tool_timeout(&d.tools, "mkvpropedit"');
check(
  "77 เก็บปกเดิมก่อนสั่ง mkvpropedit เก็บไม่ได้ไม่แก้ไฟล์",
  keepAt > 0 &&
    propAt > keepAt &&
    /\(job\.keep_old\)\([\s\S]{0,120}\.map_err\([\s\S]{0,260}?\}\s*\)\?;/.test(cover) &&
    /let keep_old = \|[\s\S]{0,120}keep_old\(app, /.test(apply),
  `keep ${keepAt} prop ${propAt}`,
);
check(
  "77 เก็บทุกปกที่ภาพจะหาย (แทนที่และลบ) ไม่ใช่แค่อันที่ลบ",
  /&plan\.lost\(\)/.test(cover) && /self\s*\.replace\s*\.iter\(\)\s*\.chain\(self\.delete\.iter\(\)\)/.test(plan),
);
check(
  "77 คำสั่งรายการปกเดิมกับคืนปกลงทะเบียนทั้งรุ่นทดสอบและรุ่นจริง",
  (libRs.match(/poster_old_covers/g) ?? []).length === 1 && (libRs.match(/poster_restore_old/g) ?? []).length === 1,
);
check("77 โฟลเดอร์ปกเดิมเปิดให้แท็ก img อ่านได้", conf.includes("$APPLOCALDATA/cover-backup/**"));
check(
  "77 คืนปกก็เก็บปกที่อยู่ในไฟล์ตอนนั้นก่อน และตรวจด้วยการดึงรูปเทียบ",
  /fn put_back[\s\S]*keep_files\([\s\S]*"mkvpropedit"[\s\S]*verify_cover\(/.test(old),
);
check(
  "78 หลังเปลี่ยนปก อ่านทุกแพ็กเก็ตทั้งไฟล์เมื่อเปิดตัวเลือกตรวจไฟล์ใหม่",
  /if check_output \{[\s\S]{0,200}read_all\(\s*&d\.tools,\s*target/.test(cover) &&
    /ReadAll::Bad\(first\)\) => return Err/.test(cover),
);
check(
  "78 ตัวอ่านทั้งไฟล์ตัวเดียวกับที่ตรวจไฟล์ต้นทาง",
  /must_read_to_end\(/.test(apply) &&
    /pub fn must_read_to_end[\s\S]*read_all\(c\.tools, c\.src/.test(pre) &&
    (pre.match(/"-c", "copy", "-f", "null"/g) ?? []).length === 1,
);
check("79 หน้าจอส่งลายนิ้วมือรูปที่กดใช้ไปกับคำสั่งเขียน", /chosenSha: choice\.render\.sha/.test(run));
check(
  "79 ฝั่ง Rust เทียบลายนิ้วมือก่อนแตะไฟล์ ไม่ตรงไม่ทำ",
  /chosen_sha\(poster\) != want\?/.test(posterPre) &&
    /if let Some\(p\) = chosen_problem\([^{]{0,90}\{\s*return Err\(p\)/.test(apply) &&
    apply.indexOf("chosen_problem(&poster") < apply.indexOf("must_be_free(&src"),
);
check(
  "80 บันทึกคลังแล้วทำสำเนารายชั่วโมง และตอนเปิดลองสำเนาเมื่อไฟล์หลักกับ .bak เสียทั้งคู่",
  /snapshots::after_save\(&self\.path, current_ok/.test(lib) && /snapshots::newest_first\(&path\)/.test(lib),
);
check(
  "80 เก็บ 48 ชั่วโมงทั้งหมด วันละไฟล์ 30 วัน",
  /KEEP_ALL: i64 = 48 \* HOUR/.test(snap) && /KEEP_DAILY: i64 = 30 \* DAY/.test(snap),
);
check(
  "81 แทนที่ด้วย --replace-attachment ชี้ด้วยเลข ไม่มีคำสั่งชี้ปกด้วยชื่อเหลือ",
  plan.includes('"--replace-attachment"') && !/name:\{/.test(plan + cover),
);

// ---------- ① หน้าจอ
const OLD = [
  {
    id: "a1",
    name: "cover.jpg",
    file: "/src/assets/thanks/cover-old.png",
    at: 1765500000,
    size: 182000,
    width: 600,
    height: 900,
  },
  {
    id: "a2",
    name: "cover_land.jpg",
    file: "/src/assets/thanks/cover-old.png",
    at: 1765400000,
    size: 2400000,
    width: 1280,
    height: 720,
  },
];
let vite = null;
if (!(await up())) {
  vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420", "--strictPort"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const { serveCovers } = await import("./lib/real-covers.mjs");
const b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await serveCovers(p, { "cover-old.png": { w: 600, h: 900, part: "front" } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  const openMenu = async () => {
    await p.keyboard.press("Escape").catch(() => {});
    const pos = await p.evaluate(() => {
      const bk = [...document.querySelectorAll(".book[data-mid]")].find(
        (x) => /\.mkv$/i.test(x.dataset.path ?? "") || true,
      );
      const r = bk.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 40 };
    });
    await p.mouse.click(pos.x, pos.y, { button: "right" });
    await p.waitForTimeout(400);
    return p.evaluate(() => {
      const it = document.querySelector("[data-moviemenu] [data-mm=oldCover]");
      return it
        ? {
            label: it.querySelector(".mm-lbl").textContent,
            off: it.classList.contains("off"),
            why: it.getAttribute("title") ?? it.dataset.why ?? "",
          }
        : null;
    });
  };
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง")
      ?.click(),
  );
  await p.waitForTimeout(500);
  const none = await openMenu();
  check(
    "77 หนัง MKV ที่ยังไม่มีปกเดิม ข้อ คืนปกเดิม ขึ้นแต่จาง",
    !!none && none.off && none.label === "คืนปกเดิม",
    JSON.stringify(none),
  );
  await p.evaluate((l) => {
    window.__fxOver = {
      poster_old_covers: () => l,
      poster_restore_old: (a) => {
        window.__restored = a;
        return "cover.jpg";
      },
    };
  }, OLD);
  const two = await openMenu();
  check("77 มีปกเดิมสองรูป ข้อกดได้และบอกจำนวน", !!two && !two.off && two.label === "คืนปกเดิม (2 รูป)", JSON.stringify(two));
  await p.evaluate(() => document.querySelector("[data-moviemenu] [data-mm=oldCover]").click());
  await p.waitForTimeout(500);
  const dlg = await p.evaluate(() => {
    const l = document.querySelector("[data-oldcover-list]");
    if (!l) return null;
    const cards = [...l.querySelectorAll("[data-oldcover]")];
    const imgs = cards.map((c) => c.querySelector("img").getBoundingClientRect());
    return {
      n: Number(l.dataset.oldcoverList),
      cards: cards.length,
      land: cards.map((c) => c.querySelector("img").classList.contains("land")),
      ratio: imgs.map((r) => Math.round((r.width / r.height) * 100) / 100),
      text: cards.map((c) => c.innerText.replace(/\s+/g, " ")),
      dots: (document.querySelector("[role=dialog]").innerText.match(/·/g) ?? []).length,
    };
  });
  check(
    "77 หน้าต่างแสดงปกเดิมสองการ์ด ปกตั้ง 2:3 ปกนอน 16:9 บอกชื่อ ขนาด เวลา ไม่มีจุดกลาง",
    !!dlg &&
      dlg.cards === 2 &&
      dlg.land.join() === "false,true" &&
      Math.abs(dlg.ratio[0] - 0.67) < 0.02 &&
      Math.abs(dlg.ratio[1] - 1.78) < 0.03 &&
      dlg.text[0].includes("600 × 900") &&
      dlg.text[1].includes("2.3 MB") &&
      dlg.dots === 0,
    JSON.stringify(dlg),
  );
  await p.click("[data-oldcover-restore=a2]");
  await p.waitForTimeout(500);
  const res = await p.evaluate(() => ({
    r: window.__restored,
    toast: [...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" | "),
  }));
  check(
    "77 กดคืนปกนี้ เรียกคำสั่งคืนปกด้วยไฟล์กับรูปที่กด และขึ้นแจ้งผลสำเร็จ",
    res.r?.id === "a2" && typeof res.r?.path === "string" && res.r.path.length > 0 && res.toast.includes("คืนปกเดิมแล้ว"),
    JSON.stringify(res),
  );
  await p.evaluate(() => {
    window.__fxOver = { poster_old_covers: () => [] };
  });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  check("หน้าไม่มีข้อผิดพลาด", errs.length === 0, errs.join(" | "));
} finally {
  await b.close();
  if (vite) vite.kill();
}
console.log(`\nผ่าน ${pass} จาก ${pass + failN} ข้อ`);
process.exit(failN ? 1 : 0);
