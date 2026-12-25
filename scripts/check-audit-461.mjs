// แก้สีเหลืองที่เหลือ 9 ข้อ กลุ่มซับกับ OCR ในรายงาน AUDIT-2026-12-12 ข้อ 61 ถึง 69 (BUGS ข้อ 461 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์ส และดึงฟังก์ชันหน้าจอมารันจริง ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมฝั่ง Rust ตรวจด้วยเทส subtitle/subdoc/audit_tests.rs subtitle/subconv_tests.rs ocr/suspect_tests.rs ocr/ownocr_tests.rs ocr/tesseract_tests.rs
// ของที่ต้องลองบนคอม บันทึกทับซับบนแฟลชไดรฟ์ · ตัวสอนเองกับซับไทยหลายฟอนต์ · กดหยุดตอน Tesseract อ่านภาพยาก ดู CPU (BUGS ข้อ 461 ⏳)
// node scripts/check-audit-461.mjs
import { readFileSync } from "fs";
import { stripTypeScriptTypes } from "node:module";
process.removeAllListeners("warning");

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (p) => {
  try {
    return readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
};
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};
const fnText = (src, head) => {
  const i = src.indexOf(head);
  if (i < 0) return "";
  const j = src.indexOf("\n}", i);
  return j < 0 ? "" : src.slice(i, j + 2);
};
const run = (code, names, env = {}) => {
  try {
    return new Function(
      ...Object.keys(env),
      stripTypeScriptTypes(code.replace(/^export /gm, "")) + `\nreturn { ${names.join(", ")} };`,
    )(...Object.values(env));
  } catch (e) {
    return { err: String(e) };
  }
};
const R = "src-tauri/src/";

// ---------------------------------------------------------------- ซับ
/** ยุบช่องว่าง โค้ดที่จัดบรรทัดใหม่แตกหลายบรรทัดก็ยังหาเจอ (BUGS ข้อ 1194) */
const flat = (s) =>
  s
    .replace(/\s+/g, " ")
    .replace(/([([]) /g, "$1")
    .replace(/,? ([)\]])/g, "$1")
    .replace(/ \./g, ".");
const fm = rd(R + "subtitle/subdoc/formats.rs"),
  model = rd(R + "subtitle/subdoc/model.rs"),
  wr = rd(R + "subtitle/subdoc/writer.rs");
check(
  "ข้อ 61 ช่องที่ไม่รู้จักเก็บค่าเดิมไว้กับบรรทัด",
  model.includes("pub extra: Vec<(String, String)>,") &&
    fm.includes("_ => e.extra.push((name.clone(), v.to_string())),"),
  null,
);
check(
  "ข้อ 61 เขียนค่าเดิมกลับตอนบันทึก และนับว่าเปลี่ยนเมื่อค่าเปลี่ยน",
  flat(fm).includes("e.extra.iter().find(|(k, _)| k.eq_ignore_ascii_case(name))") &&
    wr.includes("&& o.extra == e.extra"),
  null,
);
const se = rd("src/lib/subEdit.ts"),
  dlg = rd("src/components/subedit/SeDialogs.tsx");
const A = run(fnText(se, "export function autosaveNote("), ["autosaveNote"]);
const an = A.autosaveNote ?? (() => "");
check(
  "ข้อ 62 หน้าต่างฉบับบันทึกอัตโนมัติบอกค่าที่ตั้งจริง",
  an(30, 5).includes("ทุก 30 วินาที") && an(30, 5).includes("เก็บ 5 ฉบับ") && an(300, 20).includes("ทุก 5 นาที"),
  [an(30, 5), an(300, 20)],
);
check(
  "ข้อ 62 ปิดบันทึกอัตโนมัติ บอกว่าปิดอยู่ ไม่บอกว่าบันทึกให้ทุก 60 วินาที",
  an(0, 10).startsWith("บันทึกอัตโนมัติปิดอยู่") && !an(0, 10).includes("ทุก"),
  an(0, 10),
);
check(
  "ข้อ 62 หน้าต่างใช้ autosaveNote กับค่าตั้งจริง ไม่มีข้อความตายตัว",
  dlg.includes("autosaveNote(getSubPrefs().autosaveSec, getSubPrefs().autosaveKeep)") &&
    !dlg.includes("โปรแกรมบันทึกเองทุก 60 วินาที"),
  null,
);
const sd = rd(R + "subtitle/subdoc/file.rs"),
  sv = rd("src/components/subedit/useSeSave.ts");
check(
  "ข้อ 63 ไดรฟ์ที่ไม่มีถังขยะ ไฟล์เดิมเก็บเป็น .bak ข้างกัน",
  sd.includes('if mode == "replace" && !crate::app::outfile::drive_is_fixed(target) {') &&
    sd.includes("let bak = backup_name(target);") &&
    sd.includes("pub backup: Option<String>,"),
  null,
);
check(
  "ข้อ 63 บนจอบอกว่าไดรฟ์ไม่มีถังขยะ ไฟล์เดิมอยู่ที่ไหน",
  sv.includes("ไดรฟ์นี้ไม่มีถังขยะ ไฟล์เดิมเก็บเป็น ${nameOf(r.backup)} ข้างกัน") && dlg.includes("โปรแกรมเก็บไฟล์เดิมเป็น .bak ข้างกัน"),
  null,
);
const sc = rd(R + "subtitle/subconv.rs");
check(
  "ข้อ 64 TTML สะสมเวลาเริ่มของ <body> <div> ที่ครอบ แล้วบวกเข้าเวลาของ <p>",
  sc.includes('("body" | "div", false) if !self_close => stack.push(') &&
    sc.includes("let base: i64 = stack.iter().sum();") &&
    sc.includes("items.push((base + b, base + e, ttml_text(body)))"),
  null,
);
check(
  "ข้อ 64 <p/> เปล่าข้ามไป แท็กเนมสเปซ tt: อ่านได้",
  sc.includes('("p", false) if !self_close =>') && sc.includes('format!("</{name}>")'),
  null,
);

// ---------------------------------------------------------------- OCR
const sus = rd(R + "ocr/suspect.rs"),
  res = rd(R + "ocr/ocrjob/results.rs"),
  ses = rd(R + "ocr/ocrjob/session.rs");
check(
  "ข้อ 65 ตัวช่วยเทียบกับข้อความดิบของตัวหลัก ไม่ใช่ข้อความหลังแก้คำ",
  sus.includes("pub fn check_line_raw(") &&
    sus.includes("if !same_text(raw, text)") &&
    flat(res).includes("check_line_raw(&text, src,"),
  null,
);
check(
  "ข้อ 65 PaddleOCR ขนาดที่ระบุผ่าน tidy_free เหมือนตัวหลัก",
  slice(ses, 'if let Some(size) = h.strip_prefix("paddle:")', "\n        }").includes(".map(|x| tidy_free(&x.0))"),
  null,
);
const own = rd(R + "ocr/ownocr.rs") + rd(R + "ocr/ownocr_thai.rs");
check(
  "ข้อ 66 สระอาที่นิคหิตตามหลังรวมเป็นสระอำ ทั้งมีและไม่มีวรรณยุกต์",
  slice(own, "pub fn normalize_thai", "\n}").includes("if c[i] == '\\u{e32}' {") &&
    slice(own, "pub fn normalize_thai", "\n}").includes(
      "(Some(t), Some('\\u{e4d}')) if tone(t) => Some((Some(t), 3)),",
    ),
  null,
);
const job = ["ocrJob", "ocr/rows", "ocr/state"].map((f) => rd(`src/lib/${f}.ts`)).join("\n"); // แบ่งไฟล์แล้ว อ่านต่อกัน (BUGS ข้อ 841)
check(
  "ข้อ 67 กดหยุดแล้วไม่เปิดหน้าต่างสอนอีก ตอบหยุดให้ Rust เอง",
  slice(job, "async function readOne(", "\n}")
    .replace(/\s+/g, " ")
    .includes('if (j.stopping) { await ocrApi.teach({ kind: "stop" }, j.cfg); return false; }'),
  null,
);
// ข้อ 68 รัน setRowText จริงกับสถานะจำลอง
const rows = [
  { state: "wait", text: "", edited: false },
  { state: "fail", text: "", edited: false, error: "x" },
  { state: "work", text: "", edited: false },
  { state: "done", text: "a", edited: false },
];
const J = { rows, running: false };
const S = run(fnText(job, "export function setRowText("), ["setRowText"], {
  j: J,
  patchRow: (i, p) => {
    rows[i] = { ...rows[i], ...p };
  },
  namesSoon: () => {},
});
const srt = S.setRowText ?? (() => {});
[0, 1, 2, 3].forEach((i) => srt(i, `พิมพ์เอง ${i}`));
check(
  "ข้อ 68 พิมพ์เองในบรรทัดที่ยังไม่อ่านหรืออ่านพลาด นับว่าเสร็จ อ่านต่อที่เหลือไม่ทับ",
  rows[0].state === "done" && rows[1].state === "done" && rows[1].error === null,
  rows.slice(0, 2),
);
check(
  "ข้อ 68 บรรทัดที่กำลังอ่านไม่เปลี่ยนสถานะ บรรทัดที่อ่านแล้วคงเสร็จ",
  rows[2].state === "work" && rows[3].state === "done" && rows.every((r) => r.edited),
  rows.slice(2),
);
const tess = rd(R + "ocr/tesseract.rs"),
  jm = rd(R + "ocr/ocrjob/mod.rs");
check(
  "ข้อ 69 Tesseract จำกัดเธรดด้วย OMP_THREAD_LIMIT",
  tess.includes('cmd.env("OMP_THREAD_LIMIT", omp_threads().to_string());') &&
    rd(R + "app/tools.rs").includes("pub fn run_command_timeout("),
  null,
);
check(
  "ข้อ 69 กดหยุดแล้วไม่ลองซ้ำ อ่านทีละบรรทัดหยุดก่อนบรรทัดถัดไป",
  flat(tess).includes("if stopped() { return Ok(first); }") &&
    flat(tess).includes("if stopped() { return Err(STOPPED.into()); }") &&
    jm.includes("TESS_STOP.store(true") &&
    jm.includes("TESS_STOP.store(false"),
  null,
);
check(
  "ข้อ 69 หน้าจอบอกฝั่ง Rust ทันทีที่กดหยุด และภาพที่หยุดกลางทางกลับเป็นรออ่าน",
  slice(job, "export function stopOcr()", "\n}").includes("ocrApi.stop().catch(() => {});") &&
    job.includes('patchRow(i, j.stopping ? { state: "wait", error: null } : { state: "fail", error: String(e) });'),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
