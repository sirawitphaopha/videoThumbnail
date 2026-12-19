// ข้อเสนอคลังหนังผู้ใหญ่ AUDIT-2026-12-12 ข้อ 70 ถึง 76 ที่พี่กันเคาะ (BUGS ข้อ 464 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์สตรวจว่าทุกข้อต่อสายครบ ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมฝั่ง Rust ตรวจด้วยเทส javmeta/merge_tests.rs fields_tests.rs fields_sites_tests.rs
// rename_history_tests.rs browser_block_tests.rs webcookie_tests.rs face_tests.rs autocrop_tests.rs audit_tests.rs tests.rs
// แถบบนหน้าต่างเว็บตรวจด้วย check-browser-bar.mjs · ที่ต้องลองบนคอม ดูแถว BUGS ข้อ 464 ⏳
// node scripts/check-audit-464.mjs
import { readFileSync } from "fs";
const results = [];
const check = (name, ok) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}`); };
const rd = (p) => { try { return readFileSync(p, "utf8").replace(/\r\n/g, "\n"); } catch { return ""; } }; // Windows core.autocrlf ได้ CRLF (BUGS ข้อ 500)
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
// แถบกรองย้ายไป JavFilterBar.tsx (BUGS ข้อ 584.143)
const bar = rd("src/pages/shelf/JavFilterBar.tsx");
check("ข้อ 70 หน้าต่างแก้ข้อมูลมีช่องความยาว คะแนน เรื่องย่อ และบันทึกแล้วข้อมูลเดิมไม่หาย", parts.includes("data-jav-nfo-fields") && parts.includes("...p.meta,") && parts.includes("old.find((a) => [a.romaji, a.name, a.kanji].includes(name))"));

// ข้อ 71 คุกกี้ Cloudflare
const ck = rd(J + "webcookie.rs"), br = rd(J + "browser.rs"), fe = rd(J + "fetch.rs"), wv = rd(J + "webview.rs");
check("ข้อ 71 หน้าโหลดเสร็จ จดคุกกี้ของเว็บบนงาน async และแท็บใช้ User-Agent เดียวกับ curl", br.includes("super::webcookie::capture(&a_load, wv.clone(), p.url().clone())") && br.includes(".user_agent(super::fetch::BROWSER_UA)") && ck.includes("tauri::async_runtime::spawn_blocking(move ||"));
check("ข้อ 71 ตัวดึง JavDB JavBus JavLibrary ส่งคุกกี้ที่จดไว้", fe.includes('webcookie::cookie_for(&app, "javdb.com", "over18=1")') && fe.includes("&ck_db") && fe.includes("&ck_bus") && fe.includes("&ck_lib"));
check("ข้อ 71 ปุ่มล้างคุกกี้หน้าต่างเว็บลบคุกกี้ที่จดด้วย และหน้าตั้งค่าบอกเว็บที่ผ่านด่านแล้ว", wv.includes("super::webcookie::delete_file(&app);") && rd("src/pages/settings/SetAdult.tsx").includes("data-jav-cf-sites") && reg("jav_web_cookie_sites"));

// ข้อ 72 เลือกเว็บต่อช่องข้อมูล
// ค่าตั้งต้นย้ายไป store_defaults.rs ตอนเพิ่มช่องแท็ก (BUGS ข้อ 584.145) อ่านรวมสองไฟล์
const mg = rd(J + "merge.rs"), st = rd("src-tauri/src/app/store.rs") + rd("src-tauri/src/app/store_defaults.rs");
check("ข้อ 72 ตัวดึงไล่ทุกเว็บที่ลองได้ รวมผลด้วย merge::merge และหยุดเมื่อช่องที่ต้องการครบ", fe.includes("merge::need_more(&got, &prio, fill && !quick,") && fe.includes("merge::merge(&got, &prio)") && !fe.includes("return Ok(m);\n            }\n            Err(e) => errs.push(format!(\"MGStage"));
check("ข้อ 72 ค่าตั้ง jav_field_priority กับ jav_fill_missing (ตั้งต้นเปิด) และกรองช่องหรือเว็บที่ไม่รู้จัก", st.includes("pub jav_field_priority:") && st.includes("jav_fill_missing: true,") && st.includes("merge::clean_priority(&self.jav_field_priority)"));
const sj = rd("src/pages/settings/SetJavFields.tsx");
const fieldsRs = (mg.match(/pub const FIELDS: \[&str; \d+\] = \[([^\]]+)\]/)?.[1] ?? "").match(/"(\w+)"/g)?.map((x) => x.slice(1, -1)) ?? [];
// อ่านเฉพาะรายการ JAV_FIELDS (BUGS ข้อ 476.5 เพิ่ม HIRES_SITES ที่รูปแบบเหมือนกัน ตัวตรวจเดิมนับรวมเป็นช่อง)
const fieldsBlock = sj.slice(sj.indexOf("export const JAV_FIELDS"), sj.indexOf("];", sj.indexOf("export const JAV_FIELDS")));
const fieldsTs = [...fieldsBlock.matchAll(/\["(\w+)", "[^"]+"\]/g)].map((m) => m[1]);
check("ข้อ 72 หน้าตั้งค่ามีทุกช่องตรงกับฝั่ง Rust 12 ช่อง", fieldsRs.length === 12 && JSON.stringify(fieldsRs) === JSON.stringify(fieldsTs));
check("ข้อ 72 ตัวเติมช่องว่างจากหน้าต่างเว็บใช้ตัวรวมกลาง ไม่มีตัวเดิมซ้ำใน webview.rs", mg.includes("pub fn fill_empty(old: JavMeta, web: JavMeta)") && !wv.includes("fn merge_aliases") && !wv.includes("fn fill_empty"));

// ข้อ 73 ประวัติเปลี่ยนชื่อหลายชุด
const rh = rd(J + "rename_history.rs"), rn = rd(J + "rename.rs") + rd(J + "rename/names.rs"), dlg = rd("src/pages/shelf/JavRenameDialog.tsx");
check("ข้อ 73 เปลี่ยนชื่อจดเป็นชุด ย้อนชุดไหนก็ได้ ไฟล์บันทึก CSV เปิดด้วย Excel ได้", rn.includes("super::rename_history::begin(&app)?") && rh.includes("pub async fn jav_rename_undo(app: AppHandle, id: Option<String>)") && rh.includes("'\\u{feff}'") && ["jav_rename_history", "jav_rename_open_log", "jav_rename_undo"].every(reg));
check("ข้อ 73 บันทึกชุดเดียวของรุ่นก่อนย้ายเข้าประวัติ ไม่หายหลังอัปเดต", rh.includes("absorb_legacy(&mut hist, legacy.data)") && rh.includes('"jav_rename_undo.json"'));
check("ข้อ 73 หน้าต่างตั้งชื่อมีปุ่มประวัติ รายการชุด ปุ่มย้อนชุดนี้ และเปิดไฟล์บันทึก", dlg.includes("data-jav-rename-history-toggle") && rd("src/pages/shelf/JavRenameHistory.tsx").includes("data-jav-rename-undo-batch") && rd("src/pages/shelf/JavRenameHistory.tsx").includes("data-jav-rename-log"));

// ข้อ 74 ครอปตามใบหน้า
const fa = rd(J + "face.rs"), ac = rd(J + "autocrop.rs");
check("ข้อ 74 โมเดล YuNet ล็อกรุ่นที่ Hugging Face ตรวจ SHA-256 ก่อนใช้", fa.includes("resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx") && fa.includes('"8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"') && fa.includes("if !sha256_ok(&tmp)"));
check("ข้อ 74 ใช้ ONNX Runtime ตัวเดียวกับ PaddleOCR ไม่เพิ่มห้องสมุด", fa.includes("crate::ocr::paddle::ensure_env(") && !rd("src-tauri/Cargo.toml").includes("rustface"));
check("ข้อ 74 ใบหน้าเรียกเฉพาะตอนสันกล่องไม่มั่นใจหรือไม่เจอ (ช้ากว่าวิธีอื่น) เตรียมปกส่งตัวหาใบหน้าเข้าไป", ac.includes("return spine_or_face(g, face(), expect_w);") && ac.includes("    if let Some(c) = face() {\n        return face_crop(c, expect_w);") && (ac.match(/= face\(\)|, face\(\),/g) ?? []).length === 3 && rd(J + "covers_prepare.rs").includes("super::face::center_of(app, &full, proxy)"));
check("ข้อ 74 เทสของตัวครอปปกย้ายออกจากไฟล์โค้ด", !ac.includes("mod tests {") && ac.includes('#[path = "autocrop_tests.rs"]'));

// ข้อ 76 ลิงก์ถูกกัน
const bb = rd(J + "browser_block.rs");
check("ข้อ 76 ล็อกโดเมนจดลิงก์ที่ถูกกันให้แถบบน ทั้งพาไปหน้าอื่นและขอเปิดหน้าต่างใหม่", br.includes(".on_navigation(move |u| super::browser_block::check(&a_nav, u, &l_nav, false))") && br.includes("super::browser_block::check(&a_new, &u, &l_new, true)") && !br.includes(".on_navigation(nav_ok)"));
check("ข้อ 76 อนุญาตเว็บ ปิดป้าย เปิดในเบราว์เซอร์จริง (เฉพาะ http https)", ["jav_browser_allow_blocked", "jav_browser_dismiss_blocked", "jav_browser_open_external"].every(reg) && bb.includes('matches!(u.scheme(), "http" | "https")'));

// ข้อ 75 รายชื่อตั้งต้นจาก Javinizer (BUGS ข้อ 469.2)
const ns = rd(J + "names_seed.rs"), nm = rd(J + "names.rs"), csv = rd("src-tauri/data/javinizer-actresses.csv"), lic = rd("src-tauri/data/javinizer-LICENSE.txt"), thx = rd("src/pages/settings/thanks/ideas.tsx").replace(/\s+/g, " ");
check("ข้อ 75 ตาราง jvThumbs.csv ฝังมากับโปรแกรมพร้อมสัญญาอนุญาต MIT", csv.split("\n").length > 10000 && csv.startsWith('"FullName","LastName","FirstName","JapaneseName","ThumbUrl","Alias"') && lic.startsWith("MIT License") && ns.includes('include_str!("../../../data/javinizer-actresses.csv")'));
check("ข้อ 75 ชื่อที่เรียนเองชนะ รายชื่อตั้งต้นใช้เมื่อยังไม่เคยเรียน และไม่จดลงตารางที่เรียนเอง", nm.includes("or_else(|| table.get(&kanji))") && nm.includes("} else if let Some(sd) = seed {") && nm.includes("ไม่จดลงตารางที่เรียนเอง"));
check("ข้อ 75 หน้าขอบคุณบอกว่าใช้ข้อมูลของ Javinizer สัญญาอนุญาต MIT ที่อยู่ที่เก็บปัจจุบัน", thx.includes('tag: "ไอเดีย, ข้อมูล, MIT", url: "github.com/javinizer/Javinizer"') && !thx.includes("GPL-3.0\", url: \"github.com/jvlflame"));

// BUGS ข้อ 470.10 แทนคำที่เว็บเซ็นเซอร์
const un = rd(J + "uncensor.rs"), uc = rd("src-tauri/data/javinizer-uncensor.csv");
check("ข้อ 470.10 ตารางแทนคำของ Javinizer ฝังมา และตัวดึงแทนคำทุกเรื่องหลังรวมผล", uc.startsWith("Original,Replacement") && uc.includes("A*****t,Assault") && un.includes('include_str!("../../../data/javinizer-uncensor.csv")') && fe.includes("super::uncensor::fix(&mut got);") && fe.indexOf("names::fix(&names_app, &mut got);") < fe.indexOf("super::uncensor::fix(&mut got);"));
check("ข้อ 470.10 แทนเฉพาะช่องภาษาอังกฤษ ไม่แตะชื่อเรื่องญี่ปุ่น", un.includes("m.title_en = fix_text(") && !un.includes("m.title_orig = fix_text("));

// BUGS ข้อ 471.6 เรียงตามวันออก กรองตามปี วันออกไม่ขึ้นบนการ์ด
const cm = rd("src/pages/shelf/common.tsx"), uj = rd("src/pages/shelf/useJavShelf.ts"), sm = rd("src/pages/shelf/SortMenu.tsx"), sp = rd("src/pages/shelf/ShelfPage.tsx"), grid = rd("src/pages/shelf/ShelfGrid.tsx");
check("ข้อ 471.6 เมนูเรียงของคลังหนังผู้ใหญ่มีวันออกใหม่ไปเก่ากับเก่าไปใหม่ ชั้นวางปกติไม่มี", cm.includes('{ value: "release", label: "วันออก ใหม่ไปเก่า" }') && cm.includes('{ value: "release-asc", label: "วันออก เก่าไปใหม่" }') && sp.includes("extra={adult ? JAV_SORTS : undefined}") && sm.includes("const sorts = extra ? [...SORTS, ...extra] : SORTS;"));
check("ข้อ 471.6 ชั้นวางปกติที่ค่าเรียงค้างเป็นวันออก ปุ่มบอกเรียงตามชื่อ ตรงกับที่ชั้นเรียงจริง", sm.includes("(sorts.find((o) => o.value === sort) ?? SORTS[0]).label") && uj.includes('adult && (sort === "release" || sort === "release-asc")'));
// รันตัวเรียงจริง แปลงจาก TypeScript ด้วยการตัดชนิดออก
const srcSort = (cm.match(/export function sortByRelease[\s\S]*?\n}\n/) ?? [""])[0].replace(/export /, "").replace(/\(list: Movie\[\], dateOf: \(m: Movie\) => string, asc: boolean\): Movie\[\]/, "(list, dateOf, asc)");
let sortOk = false;
try {
  const byName = (a, b) => a.name.localeCompare(b.name, "th");
  const fn = new Function("byName", srcSort + "\nreturn sortByRelease;")(byName);
  const ms = [{ name: "e", d: "" }, { name: "d", d: "2023-01-05" }, { name: "b", d: "2024-11-30" }, { name: "a", d: "2023-01-05" }, { name: "c", d: "" }];
  const desc = fn(ms, (m) => m.d, false).map((m) => m.name).join(""), asc = fn(ms, (m) => m.d, true).map((m) => m.name).join("");
  sortOk = desc === "badce" && asc === "adbce";
} catch { sortOk = false; }
check("ข้อ 471.6 เรียงตามวันออกจริง ใหม่ไปเก่า badce เก่าไปใหม่ adbce เรื่องไม่มีวันออกไปท้ายทั้งสองทาง วันเท่ากันเรียงตามชื่อ", sortOk);
check("ข้อ 471.6 กรองปีเทียบสี่ตัวแรกของวันออก และตัวกรองมีช่องปี", uj.includes('if (f.year && !(x?.releaseDate ?? "").startsWith(f.year)) return false;') && bar.includes("year: string;") && bar.includes('year: "", state: "all"') && sp.includes("useState<JavFilter>(NO_JAV_FILTER)"));
check("ข้อ 471.6 แถบตัวกรองมีดรอปดาวน์กรองปีพร้อมจำนวนเรื่อง ปุ่มล้างตัวกรองล้างปีด้วย", bar.includes('<Dropdown label="กรองปี" value={p.filter.year}') && bar.includes("p.filter.year ||") && bar.includes('tag: "", year: "", state: "all", favOnly: false };') && bar.includes("onChange(NO_JAV_FILTER)") && bar.includes("note: String(yearN.get(y) ?? 0)"));
check("ข้อ 471.6 วันออกไม่ขึ้นบนการ์ดชั้นวาง แต่ขึ้นในแผงรายละเอียดคำว่า วางขาย", !grid.includes("releaseDate") && parts.includes("วางขาย <span className=\"nw\">{meta.releaseDate}</span>"));
check("ข้อ 471.6 แบ่งก้อน ShelfPage การ์ดเตือนย้ายไป ShelfNotices data-* เดิมครบ", ["data-link-resume", "data-drive-low-shelf", "data-drive-low-go", "data-drive-low-open", "data-drive-low-later", "data-drive-low-chip", "data-folder-missing"].every((x) => rd("src/pages/shelf/ShelfNotices.tsx").includes(x)) && !sp.includes("driveLater.add"));

// BUGS ข้อ 471.2 รูปนักแสดงลง .actors แบบ Javinizer
const act = rd(J + "actors.rs"), acT = rd(J + "actors_tests.rs");
check("ข้อ 471.2 ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors บนเธรดแยก หลังเขียน .nfo เสร็จ", mod.includes("pub mod actors;") && mod.indexOf('"ส่งออก .nfo",') < mod.indexOf("actors::spawn(&app, meta, PathBuf::from(&movie_path));") && act.includes("if let Some(tx) = queue()") && act.includes("thread::"));
check("ข้อ 471.2 ชื่อไฟล์มาจากชื่อเดียวกับ <actor><name> ใน .nfo ช่องว่างเป็นขีดล่าง ไม่ทับรูปเดิม เฉพาะ http https", nfo.includes("pub fn nfo_name(a: &Actress) -> &str") && nfo.includes("let name = nfo_name(a);") && act.includes("super::nfo::nfo_name(a)") && act.includes("if dest.exists() {") && act.includes('url.starts_with("https://")') && act.includes('pub const DIR: &str = ".actors";'));
check("ข้อ 471.2 ตรวจค่าตั้งกับสวิตช์ออกเน็ตก่อนโหลด ค่าตั้ง jav_actor_thumbs ตั้งต้นเปิด หน้าตั้งค่ามีสวิตช์", act.includes("if !on || !online {") && st.includes("pub jav_actor_thumbs: bool,") && st.includes("jav_actor_thumbs: true,") && rd("src/pages/settings/SetAdult.tsx").includes("data-jav-actor-thumbs") && rd("src/pages/settings/SetAdult.tsx").includes("s.javActorThumbs ?? true"));
check("ข้อ 471.2 เทส Rust ครบสี่ข้อ ชื่อไฟล์ ข้ามและตัดซ้ำ ชื่อตรง .nfo ไม่มีโฟลเดอร์", ["fn file_name_kodi_style", "fn plan_skips_and_dedupes", "fn file_name_matches_nfo_actor_name", "fn plan_without_parent_is_empty"].every((x) => acT.includes(x)) && act.includes('#[path = "actors_tests.rs"]'));

// BUGS ข้อ 471.3 เว็บดึงข้อมูลเพิ่มตาม Javinizer
const fm = rd(J + "fetch_more.rs"), fu = rd(J + "fetch_uncensored.rs"), f321 = rd(J + "fetch_jav321.rs"), jc = rd("src-tauri/src/media/javcode.rs");
check("ข้อ 471.3 รหัสไม่เซ็นเซอร์ลองเว็บของค่ายก่อน r18.dev และ Jav321 ต่อท้าย JavLibrary ไม่ใช้ตอนดึงแบบเร็ว", fe.includes("sources.extend(fetch_more::first_sources(&parsed.kind, &code, &movie_id, &proxy));") && fe.indexOf("fetch_more::first_sources") < fe.indexOf('sources.push(("r18.dev"') && fe.indexOf('sources.push(("JavLibrary"') < fe.indexOf("fetch_more::late_sources") && /if !quick \{\s*sources\.extend\(fetch_more::first_sources/.test(fe));
check("ข้อ 471.3 เลือกเว็บตามชนิดรหัส FC2 Caribbeancom (ขีดกลาง) ตระกูล 1Pondo (ขีดล่าง) Tokyo-Hot", ['"fc2" => vec!["FC2"]', `"uncensored" if date_code(code, '-') => vec!["Caribbeancom"]`, `"uncensored" if date_code(code, '_') => vec!["1Pondo"]`, '"uncensored" if tokyohot_code(code) => vec!["Tokyo-Hot"]'].every((x) => fm.includes(x)));
check("ข้อ 471.3 หน้า Caribbeancom ถอดรหัส EUC-JP ก่อนอ่าน และตัวดึงมีแบบไบต์ดิบ", fm.includes("encoding_rs::EUC_JP.decode(&bytes)") && fe.includes("pub(crate) fn http_get_bytes("));
check("ข้อ 471.3 ตัวอ่านทุกเว็บเช็กว่าเป็นเรื่องที่ขอ (FC2 twitter:title Caribbeancom รหัสในหน้า 1Pondo MovieID Tokyo-Hot 作品番号 Jav321 checked_code)", fu.includes("if num.is_empty() || !exact {") && fu.includes("moviepages/{code}/") && fu.includes("!id.eq_ignore_ascii_case(code)") && fu.includes("if !no.eq_ignore_ascii_case(code) {") && fm.includes('checked_code(m, code, "Jav321")'));
check("ข้อ 471.3 เลข FC2 เอาหลังขีดสุดท้าย ตัวดึงกับตัวอ่านใช้ฟังก์ชันเดียวกัน", fu.includes("pub fn fc2_number(code: &str) -> String") && fu.includes("let num = fc2_number(code);") && fm.includes("let num = fc2_number(code);") && !fm.includes("code.chars().filter(char::is_ascii_digit)"));
check("ข้อ 471.3 Jav321 อ่านรูปนักแสดงทีละแท็กรูป ไม่โดนลิงก์สำรองใน onerror", f321.includes('html.split("<img").skip(1)') && rd(J + "fetch_jav321_tests.rs").includes("this.onerror=null;this.src='https://www.jav321.com/mono/actjpgs/joyu_a.jpg'"));
const sitesRs = (mg.match(/pub const SITES: \[&str; \d+\] = \[([^\]]+)\]/)?.[1] ?? "").match(/"([^"]+)"/g)?.map((x) => x.slice(1, -1)) ?? [];
const sitesTs = (sj.match(/export const JAV_SITES = \[([^\]]+)\]/)?.[1] ?? "").match(/"([^"]+)"/g)?.map((x) => x.slice(1, -1)) ?? [];
check("ข้อ 471.3 475.1 รายชื่อเว็บในหน้าตั้งค่าตรงกับฝั่ง Rust 18 เว็บ (เพิ่ม av-wiki ข้อ 584.131) เว็บใหม่ทุกตัวอยู่ในรายชื่อ", sitesRs.length === 18 && ["libredmm", "AVEntertainment", "DLgetchu", "av-wiki"].every((x) => sitesRs.includes(x)) && JSON.stringify(sitesRs) === JSON.stringify(sitesTs) && ["Jav321", "FC2", "Caribbeancom", "1Pondo", "10musume", "pacopacomama", "CaribbeancomPR", "Tokyo-Hot"].every((x) => sitesRs.includes(x)));
check("ข้อ 471.3 ตัวแกะรหัสคงขีดล่างของ 1Pondo ไม่แปลงเป็นขีดกลางของ Caribbeancom", jc.includes("let sep = if b[i + 6] == b'_' { '_' } else { '-' };") && rd("src-tauri/src/media/javcode_tests.rs").includes('assert_eq!(r5.code, "010123_001");'));
check("ข้อ 471.3 เทส Rust ของเว็บใหม่ครบ (FC2 Caribbeancom 1Pondo Tokyo-Hot Jav321 ลำดับเว็บ)", ["fn fc2_reads_meta_not_hidden_text", "fn carib_reads_spec_list", "fn d2pass_json_fields_and_site", "fn tokyohot_search_and_detail", "fn mmss_and_date_helpers", "fn fc2_number_is_after_last_dash"].every((x) => rd(J + "fetch_uncensored_tests.rs").includes(x)) && rd(J + "fetch_jav321_tests.rs").includes("fn jav321_fields") && rd(J + "fetch_more_tests.rs").includes("fn first_sites_by_code_kind"));

// BUGS ข้อ 475 เว็บชุดสองตามวิธีของ Javinizer Go กับปกความละเอียดสูง
const fx = rd(J + "fetch_extra.rs"), fh = rd(J + "fetch_hires.rs"), fmore = rd(J + "fetch_more.rs");
check("ข้อ 475.1 ลำดับเว็บเสริม รหัสทั่วไป Jav321 libredmm DLgetchu · FC2 libredmm · ไม่เซ็นเซอร์ AVEntertainment", fmore.includes('"standard" if has_cids => vec!["Jav321", "libredmm", "DLgetchu", "av-wiki"]') && fmore.includes('"fc2" => vec!["libredmm"]') && fmore.includes('"uncensored" => vec!["AVEntertainment"]'));
check("ข้อ 475.1 libredmm ใช้ /api/v1/movies รอเมื่อตอบว่ากำลังเตรียม เลือกเรื่องที่เว็บแนะนำเมื่อรหัสซ้ำ", fmore.includes("https://www.libredmm.com/api/v1/movies/{}") && fmore.includes("Libre::Pending if pending < 2") && fx.includes('w.get("preferred").and_then(Value::as_bool) == Some(true)'));
check("ข้อ 475.1 AVEntertainment ค้นแบบใส่ lang กับ v (ที่อยู่ของ Javinizer ตอบ 404) ตัด DL หน้าเลขสินค้าแล้วเทียบรหัส", fmore.includes("/ppv/search?keyword={}&lang=2&v=1") && fx.includes('i.strip_prefix("DL")') && fx.includes("pub fn ave_same(item: &str, code: &str) -> bool"));
check("ข้อ 475.1 DLgetchu ถอดรหัส EUC-JP และรับเฉพาะเรื่องที่ชื่อมีรหัส", fmore.includes('pace::call("DLgetchu"') && fmore.includes("encoding_rs::EUC_JP.decode(&b)") && fx.includes("contains_code(&text, &want)") && fx.includes("!contains_code(&title, &norm_code(code))"));
check("ข้อ 475.4 ปกความละเอียดสูง XCITY ก่อน av-channel รับรูปกว้างตั้งแต่ 1000 จุด วัดจากหัวไฟล์ 64 KB", fh.includes("pub const MIN_WIDTH: u32 = 1000;") && fmore.indexOf('pace::call("XCITY"') < fmore.indexOf('pace::call("av-channel"') && fe.includes('&["-r", "0-65535"]') && fh.includes("pub fn jpeg_size(b: &[u8]) -> Option<(u32, u32)>"));
check("ข้อ 475.4 ตัวดึงใช้ปกความละเอียดสูงเมื่อเปิดค่าตั้ง ไม่ใช่ดึงแบบเร็ว และไม่ได้ตั้งเว็บของช่องปกเอง", fe.includes('if hires && !quick && !probe && !prio.contains_key("cover")') && st.includes("pub jav_hires_covers: bool,") && st.includes("jav_hires_covers: true,") && sj.includes("data-jav-hires") && sj.includes("p.s.javHiresCovers ?? true"));
check("ข้อ 475.2 ให้เครดิต Javinizer Go (MIT) ในหัวไฟล์ตัวอ่านที่ยกวิธีมา", fx.includes("Javinizer Go 1.8.0 (MIT") && fh.includes("Javinizer Go 1.8.0 (MIT"));
check("ข้อ 475 เทส Rust ครบ (libredmm AVE DLgetchu JPEG XCITY av-channel ลำดับเว็บ)", ["fn libredmm_movie_fields", "fn libredmm_retry_pending_and_missing", "fn ave_search_detail_and_match", "fn dlgetchu_pick_and_detail"].every((x) => rd(J + "fetch_extra_tests.rs").includes(x)) && ["fn jpeg_size_reads_sof", "fn xcity_links_and_spread", "fn avchannel_site_id_and_cover", "fn label_number_and_keywords"].every((x) => rd(J + "fetch_hires_tests.rs").includes(x)) && rd(J + "fetch_more_tests.rs").includes("fn late_sites_by_code_kind"));

// BUGS ข้อ 476 ปกจากทุกเว็บให้กดเลือก
const cc = rd(J + "covers_cands.rs"), cvr = rd(J + "covers.rs"), ckp = rd(J + "covers_keep.rs");
check("ข้อ 476.1 ข้อมูลเรื่องเก็บปกของทุกเว็บ ตัวรวมผลรวมลิงก์ซ้ำ หน้าต่างเว็บคงปกเดิม", mod.includes("pub covers: Vec<CoverSrc>,") && mg.includes("out.covers = cover_sources(results);") && mg.includes("out.covers = cover_sources(&[base, web.clone()]);"));
check("ข้อ 476.3 รวมเฉพาะไฟล์ที่ไบต์เหมือนกันเป๊ะ (sha256) บอกทุกเว็บที่ให้ไฟล์นั้น ขนาดไฟล์ นามสกุล ขนาดภาพ", cc.includes("Sha256::digest(b)") && cc.includes("match out.iter_mut().find(|o| o.id == it.id)") && ["pub sites: Vec<String>,", "pub bytes: u64,", "pub ext: String,", "pub w: u32,"].every((x) => cc.includes(x)));
const cpr = rd(J + "covers_prepare.rs").replace(/\s*\n\s*(?=\.)/g, "").replace(/\s*\n\s*/g, " "); // แยกจาก covers.rs ตอน BUGS ข้อ 694 ยุบบรรทัดที่ fmt จัดใหม่
check("ข้อ 476.1 เตรียมปกโหลดทุกตัวเลือก ตัวใหญ่กว่า 20% ไม่มีลายน้ำใช้แทน คงแบบที่คนเลือกไว้ก่อนคิดกรอบ", cpr.includes("rec.cands = build_cands(") && cpr.includes("bigger(&rec.cands, cur_w)") && cpr.indexOf("o.picked && has_choice(&rec, &o.chosen)") < cpr.indexOf("let (full_path, ps) = match rec.chosen.as_str()") && cc.includes("u64::from(c.w) * 10 >= u64::from(cur_w) * 12"));
check("ข้อ 476.1 เลือกตัวเลือกด้วย cand:<รหัสไฟล์> จำไว้ ดึงซ้ำไม่ทับ ใช้ไฟล์ของตัวเลือกทั้งจับคู่และบันทึก PNG", cvr.includes('c.starts_with("cand:")') && cvr.includes("rec.picked = true;") && ckp.includes("super::covers::has_choice(rec, &old.chosen)") && rd("src/lib/api/jav.ts").includes("export function chosenPath(rec: CoverRec)"));
check("ข้อ 476.1 หน้าดึงข้อมูลส่งรายการปกไปเตรียมปก", rd("src/pages/shelf/JavBatchDialog.tsx").includes("got.coverUrl, got.covers)"));
check("ข้อ 476.5 ค่าตั้งดึงปกจากทุกเว็บ (ตั้งต้นเปิด) ไล่ครบทุกเว็บเมื่อเปิด เว็บที่ปิดไม่เอาปก", st.includes("jav_cover_collect: true,") && st.includes("pub jav_cover_skip: Vec<String>,") && fe.includes("!(collect && !quick)") && fe.includes("m.cover_url.clear();") && fmore.includes('let off = |site: &str| skip.iter().any(|s| s == site);'));
check("ข้อ 476.2 หน้าต่างเทียบรูปมีแบบทั้งหมด วางทุกรูปข้างกัน", rd("src/components/ImageCompare.tsx").includes('data-icmp-mode="all"') && rd("src/pages/settings/JavCoverCands.tsx").includes('start="all"'));
check("ข้อ 476 แบ่ง covers.rs ไม่เกิน 450 บรรทัด ตัวเรียนวิธีครอปไป covers_learn.rs เทสในไฟล์ไป covers_tests.rs", cvr.split("\n").length < 450 && rd(J + "covers_learn.rs").includes("pub async fn jav_crop_learn_folder") && lib.includes("app::javmeta::covers_learn::jav_crop_learn_folder") && !cvr.includes("mod tests {"));
check("ข้อ 476 เทส Rust ของตัวเลือกปกกับตัวรวมรายการปก", ["fn ext_from_url", "fn sha_is_hex_and_byte_exact", "fn group_merges_only_identical_bytes", "fn bigger_needs_20_percent_and_no_watermark"].every((x) => rd(J + "covers_cands_tests.rs").includes(x)) && rd(J + "merge_tests.rs").includes("fn cover_sources_keep_every_site_and_merge_same_url"));

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
