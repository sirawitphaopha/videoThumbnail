// ตัวตรวจครึ่งหลังของ BUGS ข้อ 482 · AUDIT-2026-12-12 ข้อ 84 PNG 16 บิต · ข้อ 85 ภาพสรุปทั้งเรื่อง · ข้อ 87 ตรวจโครง MKV แบบ mkvalidator
// ① หน้าจอผ่านระบบจำลอง (docs/mockups/theme-live-app.html) หน้าตั้งค่าหัวข้อเฟรม ตัวตัดสินว่าต้องถามก่อนบันทึกไหม เมนูคลิกขวากับหน้าต่างภาพสรุป
// ② ข้อตรวจโค้ดฝั่ง Rust ที่ cargo test บนเครื่องคลาวด์รันไม่ได้ทั้งชุด (ตัวคิดล้วนมีเทสใน png16_tests.rs sheet_tests.rs mkvcheck_tests.rs)
// รัน node scripts/check-audit-482b.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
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
// ไฟล์ Rust ถูกแบ่งและจัดบรรทัดแล้ว รวมไฟล์ของเรื่องเดียวกันและยุบช่องว่างก่อนหา (BUGS ข้อ 1176)
const rust = (...files) =>
  files
    .map((f) => rd(`src-tauri/src/${f}.rs`))
    .join("\n")
    .replace(/\s+/g, " ");
const save = rust("grab/save", "grab/save_name", "grab/save_img"),
  png16 = rd("src-tauri/src/grab/png16.rs"),
  sheet = rd("src-tauri/src/grab/sheet.rs");
const st = rd("src-tauri/src/media/check/structure.rs"),
  scan = rust("media/check/scan", "media/check/scan_deep"),
  mc = rd("src-tauri/src/media/check/mkvcheck.rs");
const libRs = rd("src-tauri/src/commands.rs"),
  grabMod = rd("src-tauri/src/grab/mod.rs");
check(
  "84 หนัง 10 บิตหรือ HDR ตั้งเป็น PNG และเปิด PNG 16 บิต ได้ PNG ไม่ใช่ HEIC",
  /if rich \{ return if fmt == "png" && png16 \{ "png" \} else \{ "heic" \}; \}/.test(save),
);
check("84 PNG 16 บิตใส่ cICP เฉพาะหนัง HDR", /png16_bytes\(&img, c\.hdr\.then_some\(\(prim, tr\)\)\)/.test(save));
check(
  "84 ก้อน cICP มาก่อน IDAT เมทริกซ์ 0 ช่วงเต็ม 1",
  /out\.extend\(&png\[\.\.33\]\);\s*out\.extend\(cicp_chunk/.test(png16) &&
    /body\.extend\(\[prim, transfer, 0, 1\]\)/.test(png16),
);
check("84 ค่าตั้ง png16 ตั้งต้นเปิด", /png16: true/.test(grabMod));
check(
  "85 ภาพเล็กกระจายกึ่งกลางช่วงของตัวเอง ไม่เกิน 100 ภาพ",
  /duration \* \(i as f64 \+ 0\.5\) \/ n as f64/.test(sheet) && /MAX_SHOTS: u32 = 100/.test(sheet),
);
check(
  "85 บันทึกไม่ทับไฟล์เดิม เช็กว่าเป็นภาพจริงก่อนเขียน",
  /create_new\(true\)/.test(sheet) && /image::load_from_memory\(&bytes\)/.test(sheet),
);
check(
  "85 สองคำสั่งลงทะเบียนทั้งรุ่นทดสอบและรุ่นจริง",
  (libRs.match(/grab_sheet_frames/g) ?? []).length === 1 && (libRs.match(/grab_sheet_save/g) ?? []).length === 1,
);
check(
  "87 ตรวจแบบเร็วใช้ผลตรวจโครง MKV ที่ไม่ใช่ Cluster",
  /super::mkvcheck::check\(path, false, &\|\| false\)/.test(st) && /Some\(why\) => Structure::Broken\(why\)/.test(st),
);
check(
  "87 ตรวจละเอียดตรวจ CRC-32 ของ Cluster บอกนาที",
  /super::mkvcheck::check_with\(path, true, [^;]*stop\)\?/.test(scan) && /CRC-32 ของ Cluster ไม่ตรง/.test(scan),
);
check(
  "87 CRC-32 คิดข้อมูลหลังก้อน CRC เทียบค่าแบบ little-endian",
  /crc32fast::hash\(&data\[6\.\.\]\) == stored/.test(mc) && /u32::from_le_bytes/.test(mc),
);

// ---------- ① หน้าจอ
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
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  const nav = (l) =>
    p.evaluate(
      (l) =>
        [...document.querySelectorAll("[data-navbar] button")]
          .find((x) => x.querySelector(".navtxt")?.textContent.trim() === l)
          ?.click(),
      l,
    );
  // 84 ตัวตัดสินว่าต้องถามก่อนบันทึกไหม
  const rd84 = await p.evaluate(() => {
    const f = window.__hdrLib.richDecide,
      deep = { hdr: false, deep: true, bits: 10 };
    return {
      on: f(deep, "png", undefined, true),
      off: f(deep, "png", undefined, false),
      jpg: f(deep, "jpg", undefined, true),
      sdr: f({ hdr: false, deep: false }, "png", undefined, true),
    };
  });
  check(
    "84 PNG กับ PNG 16 บิตเปิด เก็บสีเต็มไม่ต้องถาม · ปิดหรือ JPG ถามแบบเดิม · หนังธรรมดาไม่แตะ",
    rd84.on?.hdr === true && rd84.off === "ask" && rd84.jpg === "ask" && rd84.sdr?.hdr === false,
    JSON.stringify(rd84),
  );
  // หน้าตั้งค่าหัวข้อเฟรม
  await nav("ตั้งค่า");
  await p.waitForSelector("[data-setnav=frames]");
  await p.click("[data-setnav=frames]");
  await p.waitForTimeout(300);
  const fr = await p.evaluate(() => {
    const c = document.querySelector("[data-setcard=frames]");
    const r16 = c.querySelector("[data-frames-row=png16]"),
      rs = c.querySelector("[data-frames-row=sheet]");
    return {
      r16: !!r16,
      sw:
        r16?.querySelector("button[role=switch],button[aria-pressed],.switch")?.getAttribute("aria-checked") ??
        r16?.querySelector("button")?.getAttribute("aria-pressed"),
      txt16: r16?.innerText.replace(/\s+/g, " "),
      rs: !!rs,
      sheetTxt: rs?.innerText.replace(/\s+/g, " "),
      dots: (c.innerText.match(/·/g) ?? []).length,
    };
  });
  check(
    "84 หน้าตั้งค่าหัวข้อเฟรมมีแถว PNG 16 บิต สวิตช์เปิดอยู่ ไม่มีจุดกลาง",
    fr.r16 && fr.sw === "true" && fr.txt16.includes("PNG 16 บิต") && fr.txt16.includes("ไม่ตัดบิต") && fr.dots === 0,
    JSON.stringify(fr),
  );
  check(
    "85 หน้าตั้งค่าหัวข้อเฟรมมีแถวภาพสรุปทั้งเรื่อง ตั้งต้น 4 คอลัมน์ 4 แถว รวม 16 ภาพ",
    fr.rs &&
      fr.sheetTxt.includes("4 คอลัมน์ 4 แถว รวม 16 ภาพ") &&
      fr.sheetTxt.includes("4 คอลัมน์") &&
      fr.sheetTxt.includes("4 แถว"),
    JSON.stringify(fr),
  );
  await p.click("[data-frames-row=png16] button");
  await p.waitForTimeout(300);
  const off = await p.evaluate(() => {
    const r = document.querySelector("[data-frames-row=png16]");
    const bt = r.querySelector("button");
    return bt.getAttribute("aria-checked") ?? bt.getAttribute("aria-pressed");
  });
  check("84 กดสวิตช์ PNG 16 บิตแล้วปิด", off === "false", String(off));
  await p.click("[data-frames-row=png16] button");
  await p.waitForTimeout(200);
  // 85 เมนูคลิกขวากับหน้าต่างภาพสรุป
  await nav("ชั้นวางหนัง");
  await p.waitForTimeout(500);
  const pos = await p.evaluate(() => {
    const bk = document.querySelector(".book[data-mid]");
    const r = bk.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 40 };
  });
  await p.mouse.click(pos.x, pos.y, { button: "right" });
  await p.waitForTimeout(400);
  const mi = await p.evaluate(() => {
    const ids = [...document.querySelectorAll("[data-moviemenu] [data-mm]")].map((x) => x.dataset.mm);
    const it = document.querySelector("[data-moviemenu] [data-mm=sheet]");
    return {
      at: ids.indexOf("sheet"),
      grab: ids.indexOf("grab"),
      off: it?.classList.contains("off"),
      label: it?.querySelector(".mm-lbl")?.textContent,
    };
  });
  check(
    "85 คลิกขวาหนังมีข้อ ภาพสรุปทั้งเรื่อง ต่อจากแยกเฟรม กดได้",
    mi.at === mi.grab + 1 && mi.off === false && mi.label === "ภาพสรุปทั้งเรื่อง",
    JSON.stringify(mi),
  );
  await p.evaluate(() => document.querySelector("[data-moviemenu] [data-mm=sheet]").click());
  await p.waitForSelector("[data-sheet-canvas]", { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(400);
  const cvs = () =>
    p.evaluate(() => {
      const c = document.querySelector("[data-sheet-canvas]");
      const r = c?.getBoundingClientRect();
      const d = c?.closest("[role=dialog]")?.getBoundingClientRect();
      const v = document.querySelector("[data-sheet-view]");
      return c
        ? {
            n: c.dataset.sheetCanvas,
            w: c.width,
            h: c.height,
            shownW: Math.round(r.width),
            inDlg: r.right <= d.right + 1,
            scroll: v.scrollHeight - v.clientHeight,
            info: document.querySelector("[data-sheet-info]").innerText,
            dots: (c.closest("[role=dialog]").innerText.match(/·/g) ?? []).length,
          }
        : null;
    });
  const c1 = await cvs();
  check(
    "85 หน้าต่างภาพสรุปวาด 16 ภาพ แผ่นกว้าง 1920 จุด ย่อพอดีกรอบ เห็นทั้งแผ่นไม่ต้องเลื่อน บอกขนาดภาพ ไม่มีจุดกลาง",
    !!c1 &&
      c1.n === "16" &&
      c1.w === 1920 &&
      c1.h > 900 &&
      c1.inDlg &&
      c1.scroll <= 0 &&
      c1.info.includes("16 ภาพ") &&
      c1.info.includes("แผ่นกว้าง 1920 จุด") &&
      c1.dots === 0,
    JSON.stringify(c1),
  );
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-sheet-ctl] .seg button")]
      .find((x) => x.textContent.trim() === "2560")
      ?.click(),
  );
  await p.waitForTimeout(900);
  const c2 = await cvs();
  check(
    "85 เปลี่ยนความกว้างเป็น 2560 ถอดภาพใหม่ แผ่นกว้าง 2560",
    !!c2 && c2.w === 2560 && c2.info.includes("2560"),
    JSON.stringify(c2),
  );
  const h0 = c2?.h ?? 0;
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-sheet-ctl] label")]
      .find((l) => l.textContent.trim().startsWith("หัวภาพ"))
      ?.querySelector("button")
      ?.click(),
  );
  await p.waitForTimeout(300);
  const c3 = await cvs();
  check("85 ปิดหัวภาพ แผ่นเตี้ยลงเท่าความสูงหัวภาพ (5% ของความกว้าง 128 จุด)", !!c3 && h0 - c3.h === 128, `${h0} → ${c3?.h}`);
  // พิกเซลมุมซ้ายบนเป็นสีพื้นมืด พิกเซลกลางช่องแรกเป็นภาพ
  const px = await p.evaluate(() => {
    const c = document.querySelector("[data-sheet-canvas]");
    const g = c.getContext("2d");
    return {
      bg: [...g.getImageData(2, 2, 1, 1).data].slice(0, 3),
      tile: [...g.getImageData(60, 60, 1, 1).data].slice(0, 3),
    };
  });
  check(
    "85 พื้นมืด #141214 ตามค่าตั้งต้น ช่องแรกมีภาพ",
    px.bg.join() === "20,18,20" && px.tile.join() !== "20,18,20",
    JSON.stringify(px),
  );
  await p.click("[data-sheet-save]");
  await p.waitForTimeout(500);
  const sv = await p.evaluate(() => ({
    s: window.__sheetSaved,
    btn: document.querySelector("[data-sheet-save]").innerText,
    toast: [...document.querySelectorAll(".toast")].map((t) => t.innerText).join(" | "),
  }));
  check(
    "85 กดบันทึก ส่งภาพ PNG ของแผ่นที่เห็นพร้อมคอลัมน์แถว ปุ่มบอกบันทึกแล้ว ขึ้นแจ้งผล",
    sv.s?.head === "data:image/png;base64," &&
      sv.s.cols === 4 &&
      sv.s.rows === 4 &&
      sv.s.len > 1000 &&
      sv.btn.includes("บันทึกแล้ว") &&
      sv.toast.includes("บันทึกภาพสรุปแล้ว"),
    JSON.stringify(sv),
  );
  check("หน้าไม่มีข้อผิดพลาด", errs.length === 0, errs.join(" | "));
  await p
    .screenshot({ path: process.env.SHOT || "/dev/null", clip: { x: 0, y: 0, width: 1280, height: 800 } })
    .catch(() => {});
} finally {
  await b.close();
  if (vite) vite.kill();
}
console.log(`\nผ่าน ${pass} จาก ${pass + failN} ข้อ`);
process.exit(failN ? 1 : 0);
