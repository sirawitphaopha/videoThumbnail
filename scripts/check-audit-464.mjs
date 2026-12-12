// ข้อเสนอคลังหนังผู้ใหญ่ AUDIT-2026-12-12 ข้อ 70 ถึง 76 ที่พี่กันเคาะ (BUGS ข้อ 464 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์สตรวจว่าทุกข้อต่อสายครบ ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมฝั่ง Rust ตรวจด้วยเทส javmeta/merge_tests.rs fields_tests.rs fields_sites_tests.rs
// rename_history_tests.rs browser_block_tests.rs webcookie_tests.rs face_tests.rs autocrop_tests.rs audit_tests.rs tests.rs
// แถบบนหน้าต่างเว็บตรวจด้วย check-browser-bar.mjs · ที่ต้องลองบนคอม ดูแถว BUGS ข้อ 464 ⏳
// node scripts/check-audit-464.mjs
import { readFileSync } from "fs";
const results = [];
const check = (name, ok) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}`); };
const rd = (p) => { try { return readFileSync(p, "utf8"); } catch { return ""; } };
const J = "src-tauri/src/app/javmeta/";
const lib = rd("src-tauri/src/lib.rs");
const reg = (cmd) => (lib.match(new RegExp(`::${cmd},`, "g")) ?? []).length === 2;

// ข้อ 70 .nfo แบบ Javinizer
const mod = rd(J + "mod.rs"), nfo = rd(J + "nfo.rs");
check("ข้อ 70 ข้อมูลเรื่องมีเรื่องย่อ ความยาว คะแนน และรูปนักแสดง", mod.includes("pub plot: String,") && mod.includes("pub runtime: String,") && mod.includes("pub rating: String,") && mod.includes("pub thumb: String,"));
check("ข้อ 70 .nfo เขียน uniqueid year runtime plot rating mpaa genre fanart role ไม่เขียนปกแนวนอนเป็นปกตั้ง (BUGS ข้อ 471.7)", ["<uniqueid type=", '"year"', '"runtime"', '"plot"', '"rating"', "<mpaa>XXX</mpaa>", 'elem("genre"', "<fanart>", "<role>Actress</role>"].every((x) => nfo.includes(x)) && !nfo.includes('<thumb aspect=\\"poster\\">{u}'));
check("ข้อ 70 ไฟล์ .nfo เดิมเก็บแท็กที่ไฟล์ใหม่ไม่ได้เขียน (เทียบจากไฟล์ใหม่ ไม่ใช่รายชื่อตายตัว) uniqueid แยกตามชนิด", nfo.includes("pub fn foreign_parts(old: &str, fresh: &str)") && !nfo.includes("OWN_TAGS") && nfo.includes('"uniqueid" => "type"'));
const sites = [rd(J + "fetch_json.rs"), rd(J + "fetch_html.rs"), rd(J + "fetch_javbus.rs"), rd(J + "fetch_javlibrary.rs")].join("\n");
check("ข้อ 70 ตัวอ่าน r18.dev FANZA JavDB MGStage JavBus JavLibrary อ่านความยาว คะแนน เรื่องย่อ รูปนักแสดง", ["runtime_mins", '"volume"', '"average"', 'key.starts_with("duration")', 'key.starts_with("rating")', 'key.contains("収録時間")', "txt introduction", 'txt.contains("長度:")', "video_length", "video_review", "image_url"].every((x) => sites.includes(x)));
const parts = rd("src/pages/shelf/JavParts.tsx");
check("ข้อ 70 หน้าต่างแก้ข้อมูลมีช่องความยาว คะแนน เรื่องย่อ และบันทึกแล้วข้อมูลเดิมไม่หาย", parts.includes("data-jav-nfo-fields") && parts.includes("...p.meta,") && parts.includes("old.find((a) => [a.romaji, a.name, a.kanji].includes(name))"));

// ข้อ 71 คุกกี้ Cloudflare
const ck = rd(J + "webcookie.rs"), br = rd(J + "browser.rs"), fe = rd(J + "fetch.rs"), wv = rd(J + "webview.rs");
check("ข้อ 71 หน้าโหลดเสร็จ จดคุกกี้ของเว็บบนงาน async และแท็บใช้ User-Agent เดียวกับ curl", br.includes("super::webcookie::capture(&a_load, wv.clone(), p.url().clone())") && br.includes(".user_agent(super::fetch::BROWSER_UA)") && ck.includes("tauri::async_runtime::spawn(async move"));
check("ข้อ 71 ตัวดึง JavDB JavBus JavLibrary ส่งคุกกี้ที่จดไว้", fe.includes('webcookie::cookie_for(&app, "javdb.com", "over18=1")') && fe.includes("&ck_db") && fe.includes("&ck_bus") && fe.includes("&ck_lib"));
check("ข้อ 71 ปุ่มล้างคุกกี้หน้าต่างเว็บลบคุกกี้ที่จดด้วย และหน้าตั้งค่าบอกเว็บที่ผ่านด่านแล้ว", wv.includes("super::webcookie::delete_file(&app);") && rd("src/pages/settings/SetAdult.tsx").includes("data-jav-cf-sites") && reg("jav_web_cookie_sites"));

// ข้อ 72 เลือกเว็บต่อช่องข้อมูล
const mg = rd(J + "merge.rs"), st = rd("src-tauri/src/app/store.rs");
check("ข้อ 72 ตัวดึงไล่ทุกเว็บที่ลองได้ รวมผลด้วย merge::merge และหยุดเมื่อช่องที่ต้องการครบ", fe.includes("merge::need_more(&got, &prio, fill && !quick, &tried)") && fe.includes("merge::merge(&got, &prio)") && !fe.includes("return Ok(m);\n            }\n            Err(e) => errs.push(format!(\"MGStage"));
check("ข้อ 72 ค่าตั้ง jav_field_priority กับ jav_fill_missing (ตั้งต้นเปิด) และกรองช่องหรือเว็บที่ไม่รู้จัก", st.includes("pub jav_field_priority:") && st.includes("jav_fill_missing: true,") && st.includes("merge::clean_priority(&self.jav_field_priority)"));
const sj = rd("src/pages/settings/SetJavFields.tsx");
const fieldsRs = (mg.match(/pub const FIELDS: \[&str; \d+\] = \[([^\]]+)\]/)?.[1] ?? "").match(/"(\w+)"/g)?.map((x) => x.slice(1, -1)) ?? [];
const fieldsTs = [...sj.matchAll(/\["(\w+)", "[^"]+"\]/g)].map((m) => m[1]);
check("ข้อ 72 หน้าตั้งค่ามีทุกช่องตรงกับฝั่ง Rust 12 ช่อง", fieldsRs.length === 12 && JSON.stringify(fieldsRs) === JSON.stringify(fieldsTs));
check("ข้อ 72 ตัวเติมช่องว่างจากหน้าต่างเว็บใช้ตัวรวมกลาง ไม่มีตัวเดิมซ้ำใน webview.rs", wv.includes("super::merge::fill_empty(old, meta)") && !wv.includes("fn merge_aliases"));

// ข้อ 73 ประวัติเปลี่ยนชื่อหลายชุด
const rh = rd(J + "rename_history.rs"), rn = rd(J + "rename.rs"), dlg = rd("src/pages/shelf/JavRenameDialog.tsx");
check("ข้อ 73 เปลี่ยนชื่อจดเป็นชุด ย้อนชุดไหนก็ได้ ไฟล์บันทึก CSV เปิดด้วย Excel ได้", rn.includes("super::rename_history::begin(&app)?") && rh.includes("pub fn jav_rename_undo(app: AppHandle, id: Option<String>)") && rh.includes("'\\u{feff}'") && ["jav_rename_history", "jav_rename_open_log", "jav_rename_undo"].every(reg));
check("ข้อ 73 บันทึกชุดเดียวของรุ่นก่อนย้ายเข้าประวัติ ไม่หายหลังอัปเดต", rh.includes("absorb_legacy(&mut hist, legacy)") && rh.includes('"jav_rename_undo.json"'));
check("ข้อ 73 หน้าต่างตั้งชื่อมีปุ่มประวัติ รายการชุด ปุ่มย้อนชุดนี้ และเปิดไฟล์บันทึก", dlg.includes("data-jav-rename-history-toggle") && rd("src/pages/shelf/JavRenameHistory.tsx").includes("data-jav-rename-undo-batch") && rd("src/pages/shelf/JavRenameHistory.tsx").includes("data-jav-rename-log"));

// ข้อ 74 ครอปตามใบหน้า
const fa = rd(J + "face.rs"), ac = rd(J + "autocrop.rs"), cv = rd(J + "covers.rs");
check("ข้อ 74 โมเดล YuNet ล็อกรุ่นที่ Hugging Face ตรวจ SHA-256 ก่อนใช้", fa.includes("resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx") && fa.includes('"8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"') && fa.includes("if !sha256_ok(&tmp)"));
check("ข้อ 74 ใช้ ONNX Runtime ตัวเดียวกับ PaddleOCR ไม่เพิ่มห้องสมุด", fa.includes("crate::ocr::paddle::ensure_env(") && !rd("src-tauri/Cargo.toml").includes("rustface"));
check("ข้อ 74 ใบหน้าเรียกเฉพาะตอนสันกล่องไม่มั่นใจหรือไม่เจอ (ช้ากว่าวิธีอื่น) เตรียมปกส่งตัวหาใบหน้าเข้าไป", ac.includes("return spine_or_face(g, face(), expect_w);") && ac.includes("    if let Some(c) = face() {\n        return face_crop(c, expect_w);") && (ac.match(/face\(\)/g) ?? []).length === 2 && cv.includes("super::face::center_of(app, &full, proxy)"));
check("ข้อ 74 เทสของตัวครอปปกย้ายออกจากไฟล์โค้ด", !ac.includes("mod tests {") && ac.includes('#[path = "autocrop_tests.rs"]'));

// ข้อ 76 ลิงก์ถูกกัน
const bb = rd(J + "browser_block.rs");
check("ข้อ 76 ล็อกโดเมนจดลิงก์ที่ถูกกันให้แถบบน ทั้งพาไปหน้าอื่นและขอเปิดหน้าต่างใหม่", br.includes(".on_navigation(move |u| super::browser_block::check(&a_nav, u, &l_nav, false))") && br.includes("super::browser_block::check(&a_new, &u, &l_new, true)") && !br.includes(".on_navigation(nav_ok)"));
check("ข้อ 76 อนุญาตเว็บ ปิดป้าย เปิดในเบราว์เซอร์จริง (เฉพาะ http https)", ["jav_browser_allow_blocked", "jav_browser_dismiss_blocked", "jav_browser_open_external"].every(reg) && bb.includes('matches!(u.scheme(), "http" | "https")'));

// ข้อ 75 รายชื่อตั้งต้นจาก Javinizer (BUGS ข้อ 469.2)
const ns = rd(J + "names_seed.rs"), nm = rd(J + "names.rs"), csv = rd("src-tauri/data/javinizer-actresses.csv"), lic = rd("src-tauri/data/javinizer-LICENSE.txt"), thx = rd("src/pages/settings/data.tsx");
check("ข้อ 75 ตาราง jvThumbs.csv ฝังมากับโปรแกรมพร้อมสัญญาอนุญาต MIT", csv.split("\n").length > 10000 && csv.startsWith('"FullName","LastName","FirstName","JapaneseName","ThumbUrl","Alias"') && lic.startsWith("MIT License") && ns.includes('include_str!("../../../data/javinizer-actresses.csv")'));
check("ข้อ 75 ชื่อที่เรียนเองชนะ รายชื่อตั้งต้นใช้เมื่อยังไม่เคยเรียน และไม่จดลงตารางที่เรียนเอง", nm.indexOf("table.get(&kanji)") < nm.indexOf("names_seed::by_kanji(&kanji)") && nm.includes("ไม่จดลงตารางที่เรียนเอง"));
check("ข้อ 75 หน้าขอบคุณบอกว่าใช้ข้อมูลของ Javinizer สัญญาอนุญาต MIT ที่อยู่ที่เก็บปัจจุบัน", thx.includes('tag: "ไอเดีย, ข้อมูล, MIT", url: "github.com/javinizer/Javinizer"') && !thx.includes("GPL-3.0\", url: \"github.com/jvlflame"));

// BUGS ข้อ 470.10 แทนคำที่เว็บเซ็นเซอร์
const un = rd(J + "uncensor.rs"), uc = rd("src-tauri/data/javinizer-uncensor.csv");
check("ข้อ 470.10 ตารางแทนคำของ Javinizer ฝังมา และตัวดึงแทนคำทุกเรื่องหลังรวมผล", uc.startsWith("Original,Replacement") && uc.includes("A*****t,Assault") && un.includes('include_str!("../../../data/javinizer-uncensor.csv")') && fe.includes("super::uncensor::fix(&mut got);") && fe.indexOf("names::fix(&names_app, &mut got);") < fe.indexOf("super::uncensor::fix(&mut got);"));
check("ข้อ 470.10 แทนเฉพาะช่องภาษาอังกฤษ ไม่แตะชื่อเรื่องญี่ปุ่น", un.includes("m.title_en = fix_text(") && !un.includes("m.title_orig = fix_text("));

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
