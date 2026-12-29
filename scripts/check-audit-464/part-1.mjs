// part-1 · ส่วนหนึ่งของ check-audit-464.mjs บรรทัด 1 ถึง 213 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อเสนอคลังหนังผู้ใหญ่ AUDIT-2026-12-12 ข้อ 70 ถึง 76 ที่พี่กันเคาะ (BUGS ข้อ 464 · เขียน 12 ธ.ค. 2569) · ข้อ 70 .nfo แบบ Javinizer · ข้อ 71 คุกกี้ Cloudflare · ข้อ 72 เลือกเว็บต่อช่องข้อมูล · ข้อ 73 ประวัติเปลี่ยนชื่อหลายชุด · ข้อ 74 ครอปตามใบหน้า
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { readFileSync } from "fs";
import { before, has } from "../lib/src-has.mjs";
const results = [];
const check = (name, ok) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}`);
};
const rd = (p) => {
  try {
    return readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
}; // Windows core.autocrlf ได้ CRLF (BUGS ข้อ 500)
const J = "src-tauri/src/app/javmeta/";
const lib = rd("src-tauri/src/commands.rs");
const reg = (cmd) => (lib.match(new RegExp(`::${cmd},`, "g")) ?? []).length === 1;

// ข้อ 70 .nfo แบบ Javinizer
const mod = rd(J + "mod.rs"),
  nfo = rd(J + "nfo.rs");
check(
  "ข้อ 70 ข้อมูลเรื่องมีเรื่องย่อ ความยาว คะแนน และรูปนักแสดง",
  mod.includes("pub plot: String,") &&
    mod.includes("pub runtime: String,") &&
    mod.includes("pub rating: String,") &&
    mod.includes("pub thumb: String,"),
);
check(
  "ข้อ 70 .nfo เขียน uniqueid year runtime plot rating mpaa genre fanart role ไม่เขียนปกแนวนอนเป็นปกตั้ง (BUGS ข้อ 471.7)",
  [
    "<uniqueid type=",
    '"year"',
    '"runtime"',
    '"plot"',
    '"rating"',
    "<mpaa>XXX</mpaa>",
    'elem("genre"',
    "<fanart>",
    "<role>Actress</role>",
  ].every((x) => nfo.includes(x)) && !nfo.includes('<thumb aspect=\\"poster\\">{u}'),
);
check(
  "ข้อ 70 ไฟล์ .nfo เดิมเก็บแท็กที่ไฟล์ใหม่ไม่ได้เขียน (เทียบจากไฟล์ใหม่ ไม่ใช่รายชื่อตายตัว) uniqueid แยกตามชนิด",
  nfo.includes("pub fn foreign_parts(old: &str, fresh: &str)") &&
    !nfo.includes("OWN_TAGS") &&
    nfo.includes('"uniqueid" => "type"'),
);
const sites = [
  rd(J + "fetch_json.rs"),
  rd(J + "fetch_html.rs"),
  rd(J + "fetch_javbus.rs"),
  rd(J + "fetch_javlibrary.rs"),
  rd(J + "fetch_mgstage.rs"), // แยกจาก fetch_html.rs
].join("\n");
check(
  "ข้อ 70 ตัวอ่าน r18.dev FANZA JavDB MGStage JavBus JavLibrary อ่านความยาว คะแนน เรื่องย่อ รูปนักแสดง",
  [
    "runtime_mins",
    '"volume"',
    '"average"',
    'key.starts_with("duration")',
    'key.starts_with("rating")',
    'key.contains("収録時間")',
    "txt introduction",
    'txt.contains("長度:")',
    "video_length",
    "video_review",
    "image_url",
  ].every((x) => sites.includes(x)),
);
// หน้าต่างแก้ข้อมูลแยกไฟล์แล้ว (BUGS ข้อ 856)
const parts = ["JavParts.tsx", "JavEditFields.tsx", "useJavEdit.ts", "JavInfoHead.tsx"]
  .map((f) => rd("src/pages/shelf/" + f))
  .join("\n");
// แถบกรองย้ายไป JavFilterBar.tsx (BUGS ข้อ 584.143)
// ตัวเลือกกับการนับอยู่ useJavFilterOpts.ts (BUGS ข้อ 1012.1)
const bar =
  rd("src/pages/shelf/JavFilterBar.tsx") +
  rd("src/pages/shelf/JavMore.tsx") +
  rd("src/pages/shelf/useJavFilterOpts.ts");
check(
  "ข้อ 70 หน้าต่างแก้ข้อมูลมีช่องความยาว คะแนน เรื่องย่อ และบันทึกแล้วข้อมูลเดิมไม่หาย",
  parts.includes("data-jav-nfo-fields") &&
    parts.includes("...p.meta,") &&
    parts.includes("old.find((a) => [a.romaji, a.name, a.kanji].includes(name))"),
);

// ข้อ 71 คุกกี้ Cloudflare
const ck = rd(J + "webcookie.rs"),
  br = rd(J + "browser.rs") + rd(J + "browser_tab.rs"), // แท็บแยกไป browser_tab.rs
  fe = rd(J + "fetch.rs"),
  fs_ = rd(J + "fetch_sources.rs"),
  fnet = rd(J + "fetch_net.rs"),
  wv = rd(J + "webview.rs");
check(
  "ข้อ 71 หน้าโหลดเสร็จ จดคุกกี้ของเว็บบนงาน async และแท็บใช้ User-Agent เดียวกับ curl",
  has(br, "super::webcookie::capture(&a_load, wv.clone(), p.url().clone())") &&
    br.includes(".user_agent(super::fetch::BROWSER_UA)") &&
    ck.includes("tauri::async_runtime::spawn_blocking(move ||"),
);
check(
  "ข้อ 71 ตัวดึง JavDB JavBus JavLibrary ส่งคุกกี้ที่จดไว้",
  has(fe, 'webcookie::cookie_for(&app, "javdb.com", "over18=1")') &&
    has(fs_, "&self.ck_db") &&
    has(fs_, "&self.ck_bus") &&
    has(fs_, "&self.ck_lib"),
);
check(
  "ข้อ 71 ปุ่มล้างคุกกี้หน้าต่างเว็บลบคุกกี้ที่จดด้วย และหน้าตั้งค่าบอกเว็บที่ผ่านด่านแล้ว",
  wv.includes("super::webcookie::delete_file(&app);") &&
    rd("src/pages/settings/SetAdultStore.tsx").includes("data-jav-cf-sites") &&
    reg("jav_web_cookie_sites"),
);

// ข้อ 72 เลือกเว็บต่อช่องข้อมูล
// ค่าตั้งต้นย้ายไป store_defaults.rs ตอนเพิ่มช่องแท็ก (BUGS ข้อ 584.145) อ่านรวมสองไฟล์
const mg = rd(J + "merge.rs"),
  st =
    rd("src-tauri/src/app/store.rs") +
    rd("src-tauri/src/app/store_defaults.rs") +
    rd("src-tauri/src/app/store_clean.rs");
check(
  "ข้อ 72 ตัวดึงไล่ทุกเว็บที่ลองได้ รวมผลด้วย merge::merge และหยุดเมื่อช่องที่ต้องการครบ",
  has(fe, "merge::need_more(&got, &prio, fill && !quick,") &&
    has(fe, "merge::merge(&got, &prio)") &&
    !has(fe, 'return Ok(m);\n            }\n            Err(e) => errs.push(format!("MGStage'),
);
check(
  "ข้อ 72 ค่าตั้ง jav_field_priority กับ jav_fill_missing (ตั้งต้นเปิด) และกรองช่องหรือเว็บที่ไม่รู้จัก",
  has(st, "pub jav_field_priority:") &&
    has(st, "jav_fill_missing: true,") &&
    has(st, "merge::clean_priority(&self.jav_field_priority)"),
);
const sj = rd("src/pages/settings/SetJavFields.tsx");
const fieldsRs =
  (mg.match(/pub const FIELDS: \[&str; \d+\] = \[([^\]]+)\]/)?.[1] ?? "")
    .match(/"(\w+)"/g)
    ?.map((x) => x.slice(1, -1)) ?? [];
// อ่านเฉพาะรายการ JAV_FIELDS (BUGS ข้อ 476.5 เพิ่ม HIRES_SITES ที่รูปแบบเหมือนกัน ตัวตรวจเดิมนับรวมเป็นช่อง)
const fieldsBlock = sj.slice(
  sj.indexOf("export const JAV_FIELDS"),
  sj.indexOf("];", sj.indexOf("export const JAV_FIELDS")),
);
const fieldsTs = [...fieldsBlock.matchAll(/\["(\w+)", "[^"]+"\]/g)].map((m) => m[1]);
check(
  "ข้อ 72 หน้าตั้งค่ามีทุกช่องตรงกับฝั่ง Rust 12 ช่อง",
  fieldsRs.length === 12 && JSON.stringify(fieldsRs) === JSON.stringify(fieldsTs),
);
// หน้าต่างเว็บให้เลือกช่องเองแล้ว ตัวเติมช่องว่างแบบเก่าถูกลบ (BUGS ข้อ 625 856)
check(
  "ข้อ 72 หน้าต่างเว็บไม่มีตัวเติมช่องว่างแบบเก่าค้าง ทั้งใน merge.rs กับ webview.rs",
  !mg.includes("fn fill_empty") && !wv.includes("fn merge_aliases") && !wv.includes("fn fill_empty"),
);

// ข้อ 73 ประวัติเปลี่ยนชื่อหลายชุด
const rh = rd(J + "rename_history.rs"),
  rn = rd(J + "rename.rs") + rd(J + "rename/names.rs"),
  dlg = rd("src/pages/shelf/JavRenameDialog.tsx");
check(
  "ข้อ 73 เปลี่ยนชื่อจดเป็นชุด ย้อนชุดไหนก็ได้ ไฟล์บันทึก CSV เปิดด้วย Excel ได้",
  rn.includes("super::rename_history::begin(&app)?") &&
    rh.includes("pub async fn jav_rename_undo(app: AppHandle, id: Option<String>)") &&
    rh.includes("'\\u{feff}'") &&
    ["jav_rename_history", "jav_rename_open_log", "jav_rename_undo"].every(reg),
);
check(
  "ข้อ 73 บันทึกชุดเดียวของรุ่นก่อนย้ายเข้าประวัติ ไม่หายหลังอัปเดต",
  rh.includes("absorb_legacy(&mut hist, legacy.data)") && rh.includes('"jav_rename_undo.json"'),
);
check(
  "ข้อ 73 หน้าต่างตั้งชื่อมีปุ่มประวัติ รายการชุด ปุ่มย้อนชุดนี้ และเปิดไฟล์บันทึก",
  dlg.includes("data-jav-rename-history-toggle") &&
    rd("src/pages/shelf/JavRenameHistory.tsx").includes("data-jav-rename-undo-batch") &&
    rd("src/pages/shelf/JavRenameHistory.tsx").includes("data-jav-rename-log"),
);

// ข้อ 74 ครอปตามใบหน้า
const fa = rd(J + "face.rs"),
  ac = rd(J + "autocrop.rs");
check(
  "ข้อ 74 โมเดล YuNet ล็อกรุ่นที่ Hugging Face ตรวจ SHA-256 ก่อนใช้",
  fa.includes("resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx") &&
    fa.includes('"8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"') &&
    fa.includes("if !sha256_ok(&tmp)"),
);
check(
  "ข้อ 74 ใช้ ONNX Runtime ตัวเดียวกับ PaddleOCR ไม่เพิ่มห้องสมุด",
  fa.includes("crate::ocr::paddle::ensure_env(") && !rd("src-tauri/Cargo.toml").includes("rustface"),
);
check(
  "ข้อ 74 ใบหน้าเรียกเฉพาะรูปที่ไม่มีสัน (ช้ากว่าวิธีอื่น) ในตัวช่วยหน้าครอปละเอียด (BUGS ข้อ 787)",
  /if look\.kind == Kind::Spine \{\s*None\s*\} else/.test(rd(J + "jacket.rs")) &&
    has(rd(J + "jacket.rs"), "super::face::center_of(app, &img, &proxy)") &&
    !ac.includes("face::"),
);
check(
  "ข้อ 74 เทสของตัวครอปปกย้ายออกจากไฟล์โค้ด",
  !ac.includes("mod tests {") && ac.includes('#[path = "autocrop_tests.rs"]'),
);

// ข้อ 76 ลิงก์ถูกกัน
const bb = rd(J + "browser_block.rs");
check(
  "ข้อ 76 ล็อกโดเมนจดลิงก์ที่ถูกกันให้แถบบน ทั้งพาไปหน้าอื่นและขอเปิดหน้าต่างใหม่",
  has(br, ".on_navigation(move |u| super::browser_block::check(&a_nav, u, &l_nav, false))") &&
    br.includes("super::browser_block::check(&a_new, &u, &l_new, true)") &&
    !br.includes(".on_navigation(nav_ok)"),
);
check(
  "ข้อ 76 อนุญาตเว็บ ปิดป้าย เปิดในเบราว์เซอร์จริง (เฉพาะ http https)",
  ["jav_browser_allow_blocked", "jav_browser_dismiss_blocked", "jav_browser_open_external"].every(reg) &&
    bb.includes('matches!(u.scheme(), "http" | "https")'),
);

export {
  readFileSync,
  before,
  has,
  results,
  check,
  rd,
  J,
  lib,
  reg,
  mod,
  nfo,
  sites,
  parts,
  bar,
  ck,
  br,
  fe,
  fs_,
  fnet,
  wv,
  mg,
  st,
  sj,
  fieldsRs,
  fieldsBlock,
  fieldsTs,
  rh,
  rn,
  dlg,
  fa,
  ac,
  bb,
};
