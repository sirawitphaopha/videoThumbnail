// ตัวตรวจ BUGS ข้อ 485 กับ 487 (ความกว้างภาพสรุปตั้งต้น ระยะเก็บสำเนาคลังหนัง) ค่าตั้งของฟีเจอร์ที่ทำในข้อ 482 · ปกเดิมที่เก็บไว้ · คำอธิบายตรวจไฟล์ใหม่ · ตรวจ CRC กับตรวจโครง MKV · สำเนาคลังหนัง
// ① หน้าจอผ่านระบบจำลอง (docs/mockups/theme-live-app.html) ② ข้อตรวจโค้ดฝั่ง Rust ที่ cargo test บนเครื่องคลาวด์รันไม่ได้ทั้งชุด
// รัน node scripts/check-audit-485.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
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
const scan = rust("media/check/scan", "media/check/scan_rough", "media/check/scan_deep"),
  st = rd("src-tauri/src/media/check/structure.rs"),
  cmod = rust("media/check/mod");
const oc = rd("src-tauri/src/cover/poster/oldcover.rs"),
  store =
    rd("src-tauri/src/app/store.rs") +
    rd("src-tauri/src/app/store_clean.rs") +
    rd("src-tauri/src/app/store_defaults.rs"),
  libRs = rd("src-tauri/src/commands.rs");
check(
  "485.3 ก่อนตรวจแต่ละชุดอ่านสวิตช์จากค่าตั้ง",
  /scan::Opts \{ crc: s\.check_crc, mkv: s\.check_mkv_structure,? \}/.test(cmod),
);
check(
  "485.3 ปิดตรวจ CRC เอา -err_detect ออกทั้งรอบหยาบและรอบหาเวลาแม่น",
  ((scan + rd("src-tauri/src/media/check/exact.rs")).match(/drop_err_detect\(&mut args, crc\);/g) ?? []).length === 2,
);
check(
  "485.3 ปิดตรวจโครง MKV ข้ามทั้งตรวจแบบเร็วและ CRC ของ Cluster",
  /Structure::Unknown\(_\) if mkv =>/.test(st) && /let crc_bad = if opts\.mkv &&/.test(scan),
);
check(
  "485.1 จำนวนปกเดิมต่อเรื่องมาจากค่าตั้ง ไม่ใช่ค่าตายตัว",
  /old_cover_keep\s*\.clamp\(1, 50\)/.test(oc) && !/const PER_FILE/.test(oc) && /keep: per_file\(app\)/.test(oc),
);
check(
  "485 ค่าตั้งใหม่สามช่อง ตั้งต้น 10 รูป เปิด เปิด ตัวคัดค่ารับ 1 ถึง 50",
  /old_cover_keep: 10,/.test(store) &&
    /check_crc: true,/.test(store) &&
    /check_mkv_structure: true,/.test(store) &&
    /\(1\.\.=50\)\.contains\(&self\.old_cover_keep\)/.test(store),
);
const snap = rd("src-tauri/src/app/library/snapshots.rs"),
  boot = rd("src-tauri/src/app/boot.rs"),
  grab = rd("src-tauri/src/grab/mod.rs"),
  csd = rd("src/pages/shelf/ContactSheetDialog.tsx");
check(
  "487.2 ค่าตั้งสำเนาคลัง ตั้งต้น 48 ชั่วโมง 30 วัน ตัวคัดค่า 1 ถึง 720 กับ 1 ถึง 3650",
  /snapshot_hours: 48,/.test(store) &&
    /snapshot_days: 30,/.test(store) &&
    /\(1\.\.=720\)\.contains\(&self\.snapshot_hours\)/.test(store) &&
    /\(1\.\.=3650\)\.contains\(&self\.snapshot_days\)/.test(store),
);
check(
  "487.2 บันทึกค่าตั้งกับตอนเปิดโปรแกรม ส่งระยะเก็บให้ตัวลบสำเนา",
  /snapshots::set_keep\(next\.snapshot_hours, next\.snapshot_days\)/.test(store) && /snapshots::set_keep\(/.test(boot),
);
check(
  "487.2 ตัวลบสำเนาใช้ระยะจากค่าตั้ง ไม่ใช่ค่าตายตัว",
  /fn prune\(times: &\[i64\], now: i64\)/.test(snap) && /KEEP_HOURS\.load/.test(snap) && /KEEP_DAYS\.load/.test(snap),
);
check(
  "487.1 ความกว้างภาพสรุปตั้งต้น 1920 รับแค่สี่ขนาด หน้าภาพสรุปเริ่มจากค่าตั้ง",
  /sheet_width: 1920/.test(grab) &&
    /\[1280, 1920, 2560, 3840\]\.contains\(&self\.sheet_width\)/.test(grab) &&
    /fi\.sheetWidth \?\? 1920/.test(csd) &&
    !/width: 1920, gap/.test(csd),
);
check(
  "485 สองคำสั่งใหม่ลงทะเบียนทั้งรุ่นทดสอบและรุ่นจริง",
  (libRs.match(/poster_old_cover_stats/g) ?? []).length === 1 && (libRs.match(/library_snapshots/g) ?? []).length === 1,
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
  const openSet = async (sec) => {
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        ?.click(),
    );
    await p.waitForSelector(`[data-setnav=${sec}]`);
    await p.click(`[data-setnav=${sec}]`);
    await p.waitForTimeout(400);
  };
  const row = (sel) =>
    p.evaluate((s) => {
      const r = document.querySelector(s);
      if (!r) return null;
      const bt = r.querySelector(":scope > span button, :scope > button");
      const sw = r.querySelector("button[aria-checked],button[aria-pressed]");
      return {
        txt: r.innerText.replace(/\s+/g, " "),
        btnWait: bt?.classList.contains("btn-wait"),
        btnTitle: bt?.getAttribute("title"),
        sw: sw?.getAttribute("aria-checked") ?? sw?.getAttribute("aria-pressed"),
        dots: (r.innerText.match(/·/g) ?? []).length,
        h: Math.round(r.getBoundingClientRect().height),
      };
    }, sel);
  // ปกเดิม ยังไม่มีอะไรเก็บไว้
  await openSet("poster");
  const oc0 = await row("[data-poster-row=oldcover]");
  check(
    "485.1 การ์ดใส่โปสเตอร์มีแถวปกเดิมที่เก็บไว้ ตั้งต้นเรื่องละ 10 รูป ยังไม่มีรูป ปุ่มเปิดโฟลเดอร์จางบอกเหตุผล",
    !!oc0 && oc0.txt.includes("เรื่องละ 10 รูป") && oc0.txt.includes("ยังไม่มีปกเดิมที่เก็บไว้") && oc0.dots === 0,
    JSON.stringify(oc0),
  );
  const ob0 = await p.evaluate(() => {
    const b = document.querySelector("[data-oldcover-open]");
    return { wait: b.classList.contains("btn-wait"), title: b.title };
  });
  check(
    "485.1 ไม่มีปกเดิม ปุ่มเปิดโฟลเดอร์กดไม่ได้พร้อมเหตุผล",
    ob0.wait && ob0.title === "ยังไม่มีปกเดิมที่เก็บไว้",
    JSON.stringify(ob0),
  );
  const out = await p.evaluate(() => {
    const r = [...document.querySelectorAll("[data-setcard=poster] .setrow")].find((x) =>
      x.innerText.includes("ตรวจไฟล์ใหม่หลังห่อเป็น MKV"),
    );
    return r?.innerText.replace(/\s+/g, " ");
  });
  check(
    "485.2 คำอธิบายตรวจไฟล์ใหม่บอกว่าเปลี่ยนปกใน MKV เดิมก็อ่านตรวจทั้งไฟล์",
    !!out && out.includes("เปลี่ยนปกในไฟล์ MKV เดิมก็อ่านตรวจทั้งไฟล์หลังแก้"),
    String(out),
  );
  // มีปกเดิม
  await p.evaluate(() => {
    window.__revealed = null;
    window.__fxOver = {
      poster_old_cover_stats: () => ({
        movies: 3,
        count: 7,
        bytes: 5 * 1024 * 1024,
        dir: "C:\\x\\cover-backup\\index.json",
      }),
      library_snapshots: () => ({
        count: 12,
        newest: 1765600000,
        oldest: 1765000000,
        bytes: 3 * 1024 * 1024,
        file: "C:\\x\\library-backups\\library-1765600000.json",
      }),
      reveal_movie: (a) => {
        window.__revealed = a.path;
        return null;
      },
    };
  });
  await openSet("folders");
  await openSet("poster");
  const oc1 = await row("[data-poster-row=oldcover]");
  await p.click("[data-oldcover-open]");
  await p.waitForTimeout(200);
  const rv1 = await p.evaluate(() => window.__revealed);
  check(
    "485.1 มีปกเดิม บอกจำนวนรูป เรื่อง ขนาดรวม กดเปิดโฟลเดอร์ส่งที่อยู่ไฟล์รายการ",
    !!oc1 &&
      oc1.txt.includes("ตอนนี้เก็บไว้ 7 รูปจาก 3 เรื่อง") &&
      oc1.txt.includes("MB") &&
      rv1 === "C:\\x\\cover-backup\\index.json",
    JSON.stringify({ oc1, rv1 }),
  );
  // เปลี่ยนจำนวนรูปต่อเรื่อง
  await p.click("[data-poster-row=oldcover] .dd-btn, [data-poster-row=oldcover] button[aria-haspopup]").catch(() => {});
  await p.waitForTimeout(250);
  const picked = await p.evaluate(() => {
    const o = [...document.querySelectorAll("[role=option], .dd-item, .menu button")].find(
      (x) => x.textContent.trim() === "เรื่องละ 20 รูป",
    );
    if (!o) return false;
    o.click();
    return true;
  });
  await p.waitForTimeout(300);
  const oc2 = await row("[data-poster-row=oldcover]");
  check(
    "485.1 เลือกเรื่องละ 20 รูปแล้วค่าตั้งเปลี่ยน",
    picked && oc2.txt.includes("เรื่องละ 20 รูป"),
    JSON.stringify({ picked, txt: oc2?.txt }),
  );
  // สำเนาคลัง
  await openSet("folders");
  const sn = await row("[data-files-row=snapshots]");
  await p.click("[data-snapshot-open]");
  await p.waitForTimeout(200);
  const rv2 = await p.evaluate(() => window.__revealed);
  check(
    "485.4 การ์ดโฟลเดอร์หนังมีแถวสำเนาคลังหนัง บอกจำนวน ขนาด ล่าสุดเมื่อไหร่ กดเปิดโฟลเดอร์ส่งสำเนาใหม่สุด",
    !!sn &&
      sn.txt.includes("มี 12 สำเนา") &&
      sn.txt.includes("ล่าสุดเมื่อ") &&
      rv2.endsWith("library-1765600000.json") &&
      sn.dots === 0,
    JSON.stringify({ sn, rv2 }),
  );
  // 487.2 ระยะเก็บสำเนา
  const pick = async (row, idx, label) => {
    const bts = await p.$$(`${row} > span .dd-btn, ${row} > span button[aria-haspopup]`);
    if (!bts[idx]) return false;
    await bts[idx].click();
    await p.waitForTimeout(250);
    const ok = await p.evaluate((l) => {
      const o = [...document.querySelectorAll("[role=option], .dd-item, .menu button")].find(
        (x) => x.textContent.trim() === l,
      );
      if (!o) return false;
      o.click();
      return true;
    }, label);
    await p.waitForTimeout(300);
    return ok;
  };
  check(
    "487.2 แถวสำเนาคลังตั้งต้นทุกชั่วโมง 48 ชม. กับวันละไฟล์ 30 วัน",
    sn.txt.includes("ทุกชั่วโมง 48 ชม.") && sn.txt.includes("วันละไฟล์ 30 วัน"),
    sn.txt,
  );
  const okH = await pick("[data-files-row=snapshots]", 0, "ทุกชั่วโมง 72 ชม.");
  const okD = await pick("[data-files-row=snapshots]", 1, "วันละไฟล์ 90 วัน");
  const sn2 = await row("[data-files-row=snapshots]");
  check(
    "487.2 เลือก 72 ชั่วโมง 90 วันแล้วค่าตั้งเปลี่ยน",
    okH && okD && sn2.txt.includes("ทุกชั่วโมง 72 ชม.") && sn2.txt.includes("วันละไฟล์ 90 วัน"),
    JSON.stringify({ okH, okD, txt: sn2?.txt }),
  );
  await p.click("[data-files-row=snapshots] .lbl button");
  await p.waitForTimeout(500);
  const tip = await p.evaluate(
    () => document.body.innerText.replace(/\s+/g, " ").match(/โปรแกรมเก็บสำเนาคลังหนัง[^]{0,160}/)?.[0] ?? "",
  );
  check(
    "487.2 กล่อง ⓘ บอกระยะตามที่เลือก ไม่ใช่ 48 กับ 30 ตายตัว",
    tip.includes("72 ชั่วโมง") && tip.includes("ย้อนหลัง 90 วัน"),
    tip,
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  // 487.1 ความกว้างภาพสรุป
  await openSet("frames");
  const sh = await row("[data-frames-row=sheet]");
  check(
    "487.1 แถวภาพสรุปตั้งต้น 4 คอลัมน์ 4 แถว กว้าง 1920",
    !!sh && sh.txt.includes("4 คอลัมน์ 4 แถว รวม 16 ภาพ กว้าง 1920 จุด") && sh.dots === 0,
    JSON.stringify(sh),
  );
  const okW = await pick("[data-frames-row=sheet]", 2, "กว้าง 2560");
  const sh2 = await row("[data-frames-row=sheet]");
  check(
    "487.1 เลือกกว้าง 2560 แล้วคำอธิบายเปลี่ยนตาม",
    okW && sh2.txt.includes("กว้าง 2560 จุด"),
    JSON.stringify({ okW, txt: sh2?.txt }),
  );
  // ตรวจไฟล์
  await openSet("check");
  const crc = await row("[data-check-row=crc]"),
    mkv = await row("[data-check-row=mkv]");
  check(
    "485.3 การ์ดตรวจไฟล์มีสวิตช์ตรวจ CRC ตอนถอด กับตรวจโครง MKV เปิดอยู่ทั้งคู่",
    crc?.sw === "true" &&
      mkv?.sw === "true" &&
      crc.txt.includes("ตรวจ CRC ตอนถอด") &&
      mkv.txt.includes("ตรวจโครง MKV") &&
      crc.dots + mkv.dots === 0,
    JSON.stringify({ crc, mkv }),
  );
  await p.click("[data-check-row=crc] button[aria-checked], [data-check-row=crc] button[aria-pressed]");
  await p.waitForTimeout(300);
  const crc2 = await row("[data-check-row=crc]");
  check("485.3 กดสวิตช์ตรวจ CRC แล้วปิด", crc2?.sw === "false", JSON.stringify(crc2));
  await p.click("[data-check-row=crc] button[aria-checked], [data-check-row=crc] button[aria-pressed]");
  await p.waitForTimeout(200);
  await p.click("[data-check-row=mkv] button[aria-checked], [data-check-row=mkv] button[aria-pressed]");
  await p.waitForTimeout(300);
  const mkv2 = await row("[data-check-row=mkv]");
  check("485.3 กดสวิตช์ตรวจโครง MKV แล้วปิด", mkv2?.sw === "false", JSON.stringify(mkv2));
  await p.click("[data-check-row=mkv] button[aria-checked], [data-check-row=mkv] button[aria-pressed]");
  await p.waitForTimeout(200);
  check("หน้าไม่มีข้อผิดพลาด", errs.length === 0, errs.join(" | "));
} finally {
  await b.close();
  if (vite) vite.kill();
}
console.log(`\nผ่าน ${pass} จาก ${pass + failN} ข้อ`);
process.exit(failN ? 1 : 0);
