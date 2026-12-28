// แก้บั๊กสีเหลืองของคลังหนังผู้ใหญ่ทั้งสิบข้อ AUDIT-2026-12-12 ข้อ 28 ถึง 37 (BUGS ข้อ 450 · เขียน 12 ธ.ค. 2569)
// ระบบจำลองหน้าโปรแกรมบนเว็บ ตรวจฟังก์ชันหน้าจอข้อ 34 · อ่านซอร์สข้อที่เหลือ · พฤติกรรมฝั่ง Rust ตรวจด้วยเทส javmeta/tests.rs browser_tests.rs
// node scripts/check-audit-450.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { has } from "./lib/src-has.mjs";
import { createRequire } from "module";
import { readFileSync } from "fs";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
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
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (f) => {
  try {
    return readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
}; // Windows core.autocrlf ได้ CRLF (BUGS ข้อ 500)
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};

// ---------------------------------------------------------------- ข้อ 34 ฟังก์ชันหน้าจอจริง
const b = await chromium.launch();
const p = await b.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
const r34 = await p.evaluate(async () => {
  const d = await import("/src/pages/shelf/JavBatchDialog.tsx");
  const c = await import("/src/pages/shelf/JavBatchCells.tsx");
  if (typeof d.keepManual !== "function" || typeof c.codeChanged !== "function") return { missing: true };
  const base = {
    movieId: "m",
    code: "SSIS-001",
    titleOrig: "",
    titleEn: "",
    releaseDate: "",
    studio: "",
    label: "",
    series: "",
    director: "",
    actresses: [],
    tags: [],
    coverUrl: "",
    source: "",
    updatedAt: "",
  };
  const manual = { ...base, titleEn: "ชื่อที่แก้เอง", studio: "S1", source: "manual" };
  const got = {
    ...base,
    titleEn: "Web title",
    studio: "S1 NO.1 STYLE",
    director: "Director X",
    releaseDate: "2024-01-01",
    source: "r18.dev",
  };
  const k = d.keepManual(manual, got);
  const row = { code: "SSIS-001", meta: got, cover: { code: "SSIS-001" }, err: "" };
  const same = c.codeChanged(row, "ssis001");
  const other = c.codeChanged(row, "SSIS-002");
  return {
    title: k.titleEn,
    studio: k.studio,
    director: k.director,
    date: k.releaseDate,
    src: k.source,
    sameMeta: !!same.meta,
    otherMeta: other.meta,
    otherCover: other.cover,
    otherCode: other.code,
  };
});
check("ข้อ 34 ดึงซ้ำแล้วบันทึก ช่องที่แก้เองคงเดิม", r34.title === "ชื่อที่แก้เอง" && r34.studio === "S1" && r34.src === "manual", r34);
check("ข้อ 34 ช่องที่ว่างเติมจากข้อมูลที่ดึงมา", r34.director === "Director X" && r34.date === "2024-01-01", r34);
check(
  "ข้อ 34 แก้รหัสเป็นรหัสอื่น ล้างข้อมูลกับปกของรหัสเดิม",
  r34.otherMeta === null && r34.otherCover === null && r34.otherCode === "SSIS-002",
  r34,
);
check("ข้อ 34 แก้ตัวพิมพ์หรือขีดของรหัสเดิม ข้อมูลยังอยู่", r34.sameMeta, r34);
check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
await b.close();
if (vite) vite.kill();

// ---------------------------------------------------------------- อ่านซอร์ส
const J = "src-tauri/src/app/javmeta/";
const wv = rd(J + "webview.rs"),
  br = rd(J + "browser.rs"),
  js = rd(J + "webview_js.rs"),
  dlg =
    rd("src/pages/shelf/useJavWeb.ts").replace(/\s+/g, " ") +
    rd("src/pages/shelf/JavWebDialog.tsx").replace(/\s+/g, " ");
check(
  "ข้อ 28 เปิดเว็บจากรหัสแล้วจำเว็บนั้นเพิ่มเป็นชุด",
  wv.includes("browser::allow_host(base_host);") && br.includes("pub(super) fn allow_host"),
  null,
);
const rn = rd(J + "rename.rs") + rd(J + "rename/names.rs"); // แยกไฟล์ตอน BUGS ข้อ 708.1
// ย้อนชื่อย้ายไป rename_history.rs ตอนทำประวัติหลายชุด (AUDIT-2026-12-12 ข้อ 73 · BUGS ข้อ 464.4) คู่ที่ข้ามยังอยู่ในชุดนั้น
const rh = rd(J + "rename_history.rs");
check(
  "ข้อ 29 ย้อนชื่อแล้วจดไฟล์ที่ข้ามไว้ กดย้อนซ้ำได้",
  slice(rh, "fn undo_now(", "\n}\n").includes("batch.pairs.clone_from(&left);") &&
    !slice(rh, "fn undo_now(", "\n}\n").includes("remove_file"),
  null,
);
check(
  "ข้อ 30 ไฟล์ข้างเคียงแบบ Jellyfin ครบ 9 คำ",
  ["poster", "fanart", "thumb", "landscape", "banner", "clearart", "clearlogo", "disc", "trailer"].every((k) =>
    slice(rn, "const JELLYFIN_TAILS", "];").includes(`"${k}"`),
  ),
  null,
);
check(
  "ข้อ 31 สคริปต์ลากกรอบบอกยกเลิกตอน Esc และกรอบเล็ก",
  js.includes(`{"cancel":true}`) &&
    js.includes("if (e.key === 'Escape') cancel();") &&
    js.includes("{ cancel(); return; }"),
  null,
);
check(
  "ข้อ 31 หน้าต่างเลิกรอเมื่อได้ยกเลิก กดปุ่มซ้ำเลิกรอได้",
  dlg.includes("if (res?.cancel) { setSniping(false); return; }") &&
    dlg.includes("if (sniping) { setSniping(false); return; }"),
  null,
);
const ff = rd(J + "fetch_files.rs");
check(
  "ข้อ 32 แคชปกตั้งชื่อตามลิงก์ เช็กว่าเป็นรูปจริง ไม่เก็บ Now Printing",
  ff.includes("cover_cache_name(code, &url)") &&
    ff.includes("image_dims(&dest).is_ok()") &&
    ff.includes("fetch_image(&url, &dest, &proxy, want_wide)"),
  null,
);
const fe = rd(J + "fetch.rs");
check(
  "ข้อ 33 MGStage อ่านรหัสจากแถว 品番 แล้วเช็กกับรหัสที่ขอ",
  rd(J + "fetch_mgstage.rs").includes('key.contains("品番")') &&
    rd(J + "fetch_sites.rs").includes('checked_code(m, code, "MGStage")'),
  null,
);
check(
  "ข้อ 35 ชื่อนักแสดง ตารางเลขค่าย บันทึกย้อนชื่อ ไม่เขียนตรงด้วย fs::write",
  !rd(J + "names.rs").includes("fs::write") &&
    !rd(J + "prefix.rs").includes("fs::write") &&
    !rn.includes("fs::write") &&
    !rh.includes("fs::write") &&
    rh.includes("super::jsonfile::update::<Vec<Batch>>"),
  null,
);
check("ข้อ 35 บันทึกย้อนชื่อจดหลังเปลี่ยนชื่อแต่ละไฟล์", slice(rn, "fn apply_all(", "\n}\n").includes("save(log);"), null);
check(
  "ข้อ 36 เปลี่ยนชื่อกับย้อนชื่อใช้ตัวย้ายแบบไม่เขียนทับ",
  slice(rn, "fn apply_all(", "\n}\n").includes("move_safe(src, &dst)") &&
    !slice(rn, "fn apply_all(", "\n}\n").includes("fs::rename") &&
    rn.includes("move_no_replace(a, b)"),
  null,
);
const lt = rd("src/pages/shelf/useJavLatest.ts"),
  fsrc = rd(J + "fetch_sources.rs");
check(
  "ข้อ 37 หน้าดึงล่าสุดดึงชื่อใต้รูปแบบเร็ว (r18.dev เว็บเดียว)",
  has(lt, 'javApi.fetchOne("latest-" + it.code, it.code, false, true)') &&
    has(fsrc, 'if self.quick { out.push(("r18.dev", Box::new(|| self.r18()))); return out; }'),
  null,
);
check("ข้อ 37 เรื่องที่ยังไม่ออกหรือยังไม่มีนักแสดงไม่จำลงแคช", fe.includes("!cache_ok(m, &today_ymd())"), null);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
