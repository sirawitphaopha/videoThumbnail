// ข้อเสนอคลังหนังผู้ใหญ่ AUDIT-2026-12-12 ข้อ 70 ถึง 76 ที่พี่กันเคาะ (BUGS ข้อ 464 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์สตรวจว่าทุกข้อต่อสายครบ ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมฝั่ง Rust ตรวจด้วยเทส javmeta/merge_tests.rs fields_tests.rs fields_sites_tests.rs
// rename_history_tests.rs browser_block_tests.rs webcookie_tests.rs face_tests.rs autocrop_tests.rs audit_tests.rs tests.rs
// แถบบนหน้าต่างเว็บตรวจด้วย check-browser-bar.mjs · ที่ต้องลองบนคอม ดูแถว BUGS ข้อ 464 ⏳
// node scripts/check-audit-464.mjs
// แบ่งเป็นส่วนในโฟลเดอร์ check-audit-464/ (BUGS ข้อ 936) part-1
import {
  J,
  bar,
  before,
  check,
  fe,
  fnet,
  fs_,
  has,
  lib,
  mg,
  mod,
  nfo,
  parts,
  rd,
  results,
  sj,
  st,
} from "./check-audit-464/part-1.mjs";

// ข้อ 75 รายชื่อตั้งต้นจาก Javinizer (BUGS ข้อ 469.2)
const ns = rd(J + "names_seed.rs"),
  nm = rd(J + "names.rs"),
  csv = rd("src-tauri/data/javinizer-actresses.csv"),
  lic = rd("src-tauri/data/javinizer-LICENSE.txt"),
  thx = rd("src/pages/settings/thanks/ideas.tsx").replace(/\s+/g, " ");
check(
  "ข้อ 75 ตาราง jvThumbs.csv ฝังมากับโปรแกรมพร้อมสัญญาอนุญาต MIT",
  csv.split("\n").length > 10000 &&
    csv.startsWith('"FullName","LastName","FirstName","JapaneseName","ThumbUrl","Alias"') &&
    lic.startsWith("MIT License") &&
    ns.includes('include_str!("../../../data/javinizer-actresses.csv")'),
);
check(
  "ข้อ 75 ชื่อที่เรียนเองชนะ รายชื่อตั้งต้นใช้เมื่อยังไม่เคยเรียน และไม่จดลงตารางที่เรียนเอง",
  nm.includes("or_else(|| table.get(&kanji))") &&
    nm.includes("} else if let Some(sd) = seed {") &&
    nm.includes("ไม่จดลงตารางที่เรียนเอง"),
);
check(
  "ข้อ 75 หน้าขอบคุณบอกว่าใช้ข้อมูลของ Javinizer สัญญาอนุญาต MIT ที่อยู่ที่เก็บปัจจุบัน",
  thx.includes('tag: "ไอเดีย, ข้อมูล, MIT", url: "github.com/javinizer/Javinizer"') &&
    !thx.includes('GPL-3.0", url: "github.com/jvlflame'),
);

// BUGS ข้อ 470.10 แทนคำที่เว็บเซ็นเซอร์
const un = rd(J + "uncensor.rs"),
  uc = rd("src-tauri/data/javinizer-uncensor.csv");
check(
  "ข้อ 470.10 ตารางแทนคำของ Javinizer ฝังมา และตัวดึงแทนคำทุกเรื่องหลังรวมผล",
  uc.startsWith("Original,Replacement") &&
    uc.includes("A*****t,Assault") &&
    un.includes('include_str!("../../../data/javinizer-uncensor.csv")') &&
    fe.includes("super::uncensor::fix(&mut got);") &&
    fe.indexOf("names::fix(&names_app, &mut got);") < fe.indexOf("super::uncensor::fix(&mut got);"),
);
check(
  "ข้อ 470.10 แทนเฉพาะช่องภาษาอังกฤษ ไม่แตะชื่อเรื่องญี่ปุ่น",
  un.includes("m.title_en = fix_text(") && !un.includes("m.title_orig = fix_text("),
);

// BUGS ข้อ 471.6 เรียงตามวันออก กรองตามปี วันออกไม่ขึ้นบนการ์ด
const cm = rd("src/pages/shelf/common.tsx"),
  uj = rd("src/pages/shelf/useJavShelf.ts"),
  sm = rd("src/pages/shelf/SortMenu.tsx"),
  sp = ["ShelfPage.tsx", "ShelfTop.tsx", "useShelfPage.ts"].map((f) => rd("src/pages/shelf/" + f)).join("\n"),
  grid = rd("src/pages/shelf/ShelfGrid.tsx");
check(
  "ข้อ 471.6 เมนูเรียงของคลังหนังผู้ใหญ่มีวันออกใหม่ไปเก่ากับเก่าไปใหม่ ชั้นวางปกติไม่มี",
  cm.includes('{ value: "release", label: "วันออก ใหม่ไปเก่า" }') &&
    cm.includes('{ value: "release-asc", label: "วันออก เก่าไปใหม่" }') &&
    sp.includes("extra={adult ? JAV_SORTS : undefined}") &&
    sm.includes("const sorts = extra ? [...SORTS, ...extra] : SORTS;"),
);
check(
  "ข้อ 471.6 ชั้นวางปกติที่ค่าเรียงค้างเป็นวันออก ปุ่มบอกเรียงตามชื่อ ตรงกับที่ชั้นเรียงจริง",
  sm.includes("(sorts.find((o) => o.value === sort) ?? SORTS[0]).label") &&
    uj.includes('adult && (sort === "release" || sort === "release-asc")'),
);
// รันตัวเรียงจริง แปลงจาก TypeScript ด้วยการตัดชนิดออก
const srcSort = (cm.match(/export function sortByRelease[\s\S]*?\n}\n/) ?? [""])[0]
  .replace(/export /, "")
  .replace(/\(list: Movie\[\], dateOf: \(m: Movie\) => string, asc: boolean\): Movie\[\]/, "(list, dateOf, asc)");
let sortOk = false;
try {
  const byName = (a, b) => a.name.localeCompare(b.name, "th");
  const fn = new Function("byName", srcSort + "\nreturn sortByRelease;")(byName);
  const ms = [
    { name: "e", d: "" },
    { name: "d", d: "2023-01-05" },
    { name: "b", d: "2024-11-30" },
    { name: "a", d: "2023-01-05" },
    { name: "c", d: "" },
  ];
  const desc = fn(ms, (m) => m.d, false)
      .map((m) => m.name)
      .join(""),
    asc = fn(ms, (m) => m.d, true)
      .map((m) => m.name)
      .join("");
  sortOk = desc === "badce" && asc === "adbce";
} catch {
  sortOk = false;
}
check("ข้อ 471.6 เรียงตามวันออกจริง ใหม่ไปเก่า badce เก่าไปใหม่ adbce เรื่องไม่มีวันออกไปท้ายทั้งสองทาง วันเท่ากันเรียงตามชื่อ", sortOk);
check(
  "ข้อ 471.6 กรองปีเทียบสี่ตัวแรกของวันออก และตัวกรองมีช่องปี",
  uj.includes('if (f.year && !(x?.releaseDate ?? "").startsWith(f.year)) return false;') &&
    bar.includes("year: string;") &&
    has(bar, 'year: "", state: "all"') &&
    sp.includes("useState<JavFilter>(NO_JAV_FILTER)"),
);
check(
  "ข้อ 471.6 แถบตัวกรองมีดรอปดาวน์กรองปีพร้อมจำนวนเรื่อง ปุ่มล้างตัวกรองล้างปีด้วย",
  /<Dropdown label="กรองปี"[^>]*value=\{p\.filter\.year\}/.test(bar) &&
    bar.includes("p.filter.year ||") &&
    has(bar, 'tag: "", year: "", state: "all", favOnly: false,') &&
    bar.includes("onChange(NO_JAV_FILTER)") &&
    bar.includes("note: String(yearN.get(y) ?? 0)"),
);
check(
  "ข้อ 471.6 วันออกไม่ขึ้นบนการ์ดชั้นวาง แต่ขึ้นในแผงรายละเอียดคำว่า วางขาย",
  !grid.includes("releaseDate") && has(parts, 'วางขาย <span className="nw">{meta.releaseDate}</span>'),
);
check(
  "ข้อ 471.6 แบ่งก้อน ShelfPage การ์ดเตือนย้ายไป ShelfNotices data-* เดิมครบ",
  [
    "data-link-resume",
    "data-drive-low-shelf",
    "data-drive-low-go",
    "data-drive-low-open",
    "data-drive-low-later",
    "data-drive-low-chip",
    "data-folder-missing",
  ].every((x) => rd("src/pages/shelf/ShelfNotices.tsx").includes(x)) && !sp.includes("driveLater.add"),
);

// BUGS ข้อ 471.2 รูปนักแสดงลง .actors แบบ Javinizer
const act = rd(J + "actors.rs"),
  acT = rd(J + "actors_tests.rs");
check(
  "ข้อ 471.2 ส่งออก .nfo แล้วโหลดรูปนักแสดงลง .actors บนเธรดแยก หลังเขียน .nfo เสร็จ",
  mod.includes("pub mod actors;") &&
    before(rd(J + "meta_cmd.rs"), '"ส่งออก .nfo",', "actors::spawn(&app, meta, Path::new(&movie_path));") &&
    act.includes("if let Some(tx) = queue()") &&
    act.includes("thread::"),
);
check(
  "ข้อ 471.2 ชื่อไฟล์มาจากชื่อเดียวกับ <actor><name> ใน .nfo ช่องว่างเป็นขีดล่าง ไม่ทับรูปเดิม เฉพาะ http https",
  nfo.includes("pub fn nfo_name(a: &Actress) -> &str") &&
    nfo.includes("let name = nfo_name(a);") &&
    act.includes("super::nfo::nfo_name(a)") &&
    act.includes("if dest.exists() {") &&
    act.includes('url.starts_with("https://")') &&
    act.includes('pub const DIR: &str = ".actors";'),
);
check(
  "ข้อ 471.2 ตรวจค่าตั้งกับสวิตช์ออกเน็ตก่อนโหลด ค่าตั้ง jav_actor_thumbs ตั้งต้นเปิด หน้าตั้งค่ามีสวิตช์",
  act.includes("if !on || !online {") &&
    st.includes("pub jav_actor_thumbs: bool,") &&
    st.includes("jav_actor_thumbs: true,") &&
    rd("src/pages/settings/SetAdult.tsx").includes("data-jav-actor-thumbs") &&
    rd("src/pages/settings/SetAdult.tsx").includes("s.javActorThumbs ?? true"),
);
check(
  "ข้อ 471.2 เทส Rust ครบสี่ข้อ ชื่อไฟล์ ข้ามและตัดซ้ำ ชื่อตรง .nfo ไม่มีโฟลเดอร์",
  [
    "fn file_name_kodi_style",
    "fn plan_skips_and_dedupes",
    "fn file_name_matches_nfo_actor_name",
    "fn plan_without_parent_is_empty",
  ].every((x) => acT.includes(x)) && act.includes('#[path = "actors_tests.rs"]'),
);

// BUGS ข้อ 471.3 เว็บดึงข้อมูลเพิ่มตาม Javinizer
const fm = rd(J + "fetch_more.rs"),
  fu = rd(J + "fetch_uncensored.rs"),
  f321 = rd(J + "fetch_jav321.rs"),
  jc = rd("src-tauri/src/media/javcode_special.rs");
check(
  "ข้อ 471.3 รหัสไม่เซ็นเซอร์ลองเว็บของค่ายก่อน r18.dev และ Jav321 ต่อท้าย JavLibrary ไม่ใช้ตอนดึงแบบเร็ว",
  has(fs_, "out.extend(fetch_more::first_sources(kind, code, id, proxy));") &&
    before(fs_, "self.quick { out.push", "fetch_more::first_sources(") &&
    before(fs_, "out.extend(fetch_more::first_sources", 'out.push(("r18.dev", Box::new(|| self.r18()))); out.push') &&
    before(fs_, '"JavLibrary", Box::new', "fetch_more::late_sources("),
);
check(
  "ข้อ 471.3 เลือกเว็บตามชนิดรหัส FC2 Caribbeancom (ขีดกลาง) ตระกูล 1Pondo (ขีดล่าง) Tokyo-Hot",
  [
    '"fc2" => vec!["FC2"]',
    `"uncensored" if date_code(code, '-') => vec!["Caribbeancom"]`,
    `"uncensored" if date_code(code, '_') => vec!["1Pondo"]`,
    '"uncensored" if tokyohot_code(code) => vec!["Tokyo-Hot"]',
  ].every((x) => fm.includes(x)),
);
check(
  "ข้อ 471.3 หน้า Caribbeancom ถอดรหัส EUC-JP ก่อนอ่าน และตัวดึงมีแบบไบต์ดิบ",
  has(fm, "encoding_rs::EUC_JP.decode(&bytes)") && has(fnet, "pub(crate) fn http_get_bytes("),
);
check(
  "ข้อ 471.3 ตัวอ่านทุกเว็บเช็กว่าเป็นเรื่องที่ขอ (FC2 twitter:title Caribbeancom รหัสในหน้า 1Pondo MovieID Tokyo-Hot 作品番号 Jav321 checked_code)",
  has(fu, "if num.is_empty() || !exact {") &&
    has(fu, "moviepages/{code}/") &&
    has(fu, "!id.eq_ignore_ascii_case(code)") &&
    has(fu, "if !no.eq_ignore_ascii_case(code) {") &&
    has(fm, 'checked_code(m, code, "Jav321")'),
);
check(
  "ข้อ 471.3 เลข FC2 เอาหลังขีดสุดท้าย ตัวดึงกับตัวอ่านใช้ฟังก์ชันเดียวกัน",
  has(fu, "pub fn fc2_number(code: &str) -> String") &&
    has(fu, "let num = fc2_number(code);") &&
    has(fm, "let num = fc2_number(code);") &&
    !has(fm, "code.chars().filter(char::is_ascii_digit)"),
);
check(
  "ข้อ 471.3 Jav321 อ่านรูปนักแสดงทีละแท็กรูป ไม่โดนลิงก์สำรองใน onerror",
  has(f321, 'html.split("<img").skip(1)') &&
    rd(J + "fetch_jav321_tests.rs").includes(
      "this.onerror=null;this.src='https://www.jav321.com/mono/actjpgs/joyu_a.jpg'",
    ),
);
const sitesRs =
  (mg.match(/pub const SITES: \[&str; \d+\] = \[([^\]]+)\]/)?.[1] ?? "")
    .match(/"([^"]+)"/g)
    ?.map((x) => x.slice(1, -1)) ?? [];
const sitesTs =
  (sj.match(/export const JAV_SITES = \[([^\]]+)\]/)?.[1] ?? "").match(/"([^"]+)"/g)?.map((x) => x.slice(1, -1)) ?? [];
check(
  "ข้อ 471.3 475.1 รายชื่อเว็บในหน้าตั้งค่าตรงกับฝั่ง Rust 19 เว็บ (เพิ่ม av-wiki ข้อ 584.131 Heydouga ข้อ 1396.9) เว็บใหม่ทุกตัวอยู่ในรายชื่อ",
  sitesRs.length === 19 &&
    ["libredmm", "AVEntertainment", "DLgetchu", "av-wiki", "Heydouga"].every((x) => sitesRs.includes(x)) &&
    JSON.stringify(sitesRs) === JSON.stringify(sitesTs) &&
    ["Jav321", "FC2", "Caribbeancom", "1Pondo", "10musume", "pacopacomama", "CaribbeancomPR", "Tokyo-Hot"].every((x) =>
      sitesRs.includes(x),
    ),
);
check(
  "ข้อ 471.3 ตัวแกะรหัสคงขีดล่างของ 1Pondo ไม่แปลงเป็นขีดกลางของ Caribbeancom",
  has(jc, "let sep = if b[i + 6] == b'_' { '_' } else { '-' };") &&
    rd("src-tauri/src/media/javcode_tests.rs").includes('assert_eq!(r5.code, "010123_001");'),
);
check(
  "ข้อ 471.3 เทส Rust ของเว็บใหม่ครบ (FC2 Caribbeancom 1Pondo Tokyo-Hot Jav321 ลำดับเว็บ)",
  [
    "fn fc2_reads_meta_not_hidden_text",
    "fn carib_reads_spec_list",
    "fn d2pass_json_fields_and_site",
    "fn tokyohot_search_and_detail",
    "fn mmss_and_date_helpers",
    "fn fc2_number_is_after_last_dash",
  ].every((x) => rd(J + "fetch_uncensored_tests.rs").includes(x)) &&
    rd(J + "fetch_jav321_tests.rs").includes("fn jav321_fields") &&
    rd(J + "fetch_more_tests.rs").includes("fn first_sites_by_code_kind"),
);

// BUGS ข้อ 475 เว็บชุดสองตามวิธีของ Javinizer Go กับปกความละเอียดสูง
const fx = rd(J + "fetch_extra.rs"),
  fdl = rd(J + "fetch_dlgetchu.rs"), // แยกจาก fetch_extra.rs
  fh = rd(J + "fetch_hires.rs"),
  fmore = rd(J + "fetch_more.rs");
check(
  "ข้อ 475.1 ลำดับเว็บเสริม รหัสทั่วไป Jav321 DLgetchu av-wiki (libredmm ถามต่อจาก FANZA) · FC2 libredmm · ไม่เซ็นเซอร์ AVEntertainment",
  fmore.includes('"standard" if has_cids => vec!["Jav321", "DLgetchu", "av-wiki"]') &&
    before(fs_, '"FANZA"', '"libredmm"') &&
    fmore.includes('"fc2" => vec!["libredmm"]') &&
    fmore.includes('"uncensored" => vec!["AVEntertainment"]'),
);
check(
  "ข้อ 475.1 libredmm ใช้ /api/v1/movies รอเมื่อตอบว่ากำลังเตรียม เลือกเรื่องที่เว็บแนะนำเมื่อรหัสซ้ำ",
  fmore.includes("https://www.libredmm.com/api/v1/movies/{}") &&
    fmore.includes("Libre::Pending if pending < 2") &&
    fx.includes('w.get("preferred").and_then(Value::as_bool) == Some(true)'),
);
check(
  "ข้อ 475.1 AVEntertainment ค้นแบบใส่ lang กับ v (ที่อยู่ของ Javinizer ตอบ 404) ตัด DL หน้าเลขสินค้าแล้วเทียบรหัส",
  fmore.includes("/ppv/search?keyword={}&lang=2&v=1") &&
    fx.includes('i.strip_prefix("DL")') &&
    fx.includes("pub fn ave_same(item: &str, code: &str) -> bool"),
);
check(
  "ข้อ 475.1 DLgetchu ถอดรหัส EUC-JP และรับเฉพาะเรื่องที่ชื่อมีรหัส",
  fmore.includes('pace::call("DLgetchu"') &&
    fmore.includes("encoding_rs::EUC_JP.decode(&b)") &&
    fdl.includes("contains_code(&text, &want)") &&
    fdl.includes("!contains_code(&title, &norm_code(code))"),
);
check(
  "ข้อ 475.4 ปกความละเอียดสูง XCITY ก่อน av-channel รับรูปกว้างตั้งแต่ 1000 จุด วัดจากหัวไฟล์ 64 KB",
  has(fh, "pub const MIN_WIDTH: u32 = 1000;") &&
    before(fh, 'on("XCITY")', 'on("av-channel")') &&
    has(fnet, '&["-r", "0-65535"]') &&
    has(fh, "pub fn jpeg_size(b: &[u8]) -> Option<(u32, u32)>"),
);
check(
  "ข้อ 475.4 ตัวดึงใช้ปกความละเอียดสูงเมื่อเปิดค่าตั้ง ไม่ใช่ดึงแบบเร็ว และไม่ได้ตั้งเว็บของช่องปกเอง",
  fe.includes('if hires && !quick && !probe && !prio.contains_key("cover")') &&
    st.includes("pub jav_hires_covers: bool,") &&
    st.includes("jav_hires_covers: true,") &&
    sj.includes("data-jav-hires") &&
    sj.includes("p.s.javHiresCovers ?? true"),
);
check(
  "ข้อ 475.2 ให้เครดิต Javinizer Go (MIT) ในหัวไฟล์ตัวอ่านที่ยกวิธีมา",
  fx.includes("Javinizer Go 1.8.0 (MIT") && fh.includes("Javinizer Go 1.8.0 (MIT"),
);
check(
  "ข้อ 475 เทส Rust ครบ (libredmm AVE DLgetchu JPEG XCITY av-channel ลำดับเว็บ)",
  ["fn libredmm_movie_fields", "fn libredmm_retry_pending_and_missing", "fn ave_search_detail_and_match"].every((x) =>
    rd(J + "fetch_extra_tests.rs").includes(x),
  ) &&
    rd(J + "fetch_dlgetchu_tests.rs").includes("fn dlgetchu_pick_and_detail") &&
    [
      "fn jpeg_size_reads_sof",
      "fn xcity_links_and_spread",
      "fn avchannel_site_id_and_cover",
      "fn label_number_and_keywords",
    ].every((x) => rd(J + "fetch_hires_tests.rs").includes(x)) &&
    rd(J + "fetch_more_tests.rs").includes("fn late_sites_by_code_kind"),
);

// BUGS ข้อ 476 ปกจากทุกเว็บให้กดเลือก
const cc = rd(J + "covers_cands.rs"),
  cvr = rd(J + "covers.rs"),
  ckp = rd(J + "covers_keep.rs");
check(
  "ข้อ 476.1 ข้อมูลเรื่องเก็บปกของทุกเว็บ ตัวรวมผลรวมลิงก์ซ้ำ",
  has(mod, "pub covers: Vec<CoverSrc>,") && has(mg, "out.covers = cover_sources(results);"),
);
check(
  "ข้อ 476.3 รวมเฉพาะไฟล์ที่ไบต์เหมือนกันเป๊ะ (sha256) บอกทุกเว็บที่ให้ไฟล์นั้น ขนาดไฟล์ นามสกุล ขนาดภาพ",
  cc.includes("Sha256::digest(b)") &&
    cc.includes("match out.iter_mut().find(|o| o.id == it.id)") &&
    ["pub sites: Vec<String>,", "pub bytes: u64,", "pub ext: String,", "pub w: u32,"].every((x) => cc.includes(x)),
);
const cpr = rd(J + "covers_prepare.rs")
  .replace(/\s*\n\s*(?=\.)/g, "")
  .replace(/\s*\n\s*/g, " "); // แยกจาก covers.rs ตอน BUGS ข้อ 694 ยุบบรรทัดที่ fmt จัดใหม่
check(
  "ข้อ 476.1 785.1 เตรียมปกโหลดทุกตัวเลือก ใบมีสันก่อน ไม่มีลายน้ำก่อน แล้วใบใหญ่ คงแบบที่คนเลือกไว้ก่อนคิดกรอบ",
  has(cpr, "rec.cands = build_cands(") &&
    has(cpr, "best_cand(rec)") &&
    before(cpr, "o.picked && has_choice(&rec, &o.chosen)", "let g = guess(") &&
    has(ckp, "(kind, clean, same.contains(&c.id), c.w, c.h, c.bytes)"),
);
check(
  "ข้อ 476.1 เลือกตัวเลือกด้วย cand:<รหัสไฟล์> จำไว้ ดึงซ้ำไม่ทับ ใช้ไฟล์ของตัวเลือกทั้งจับคู่และบันทึก PNG",
  has(cvr, 'c.starts_with("cand:")') &&
    has(cvr, "rec.picked = true;") &&
    has(ckp, "is_manual(old) && has_choice(rec, &old.chosen)") &&
    rd("src/lib/api/jav.ts").includes("export function chosenPath(rec: CoverRec)"),
);
check(
  "ข้อ 476.1 หน้าดึงข้อมูลส่งรายการปกไปเตรียมปก",
  has(rd("src/pages/shelf/useJavBatch.ts"), "got.coverUrl, got.covers, got.asked,"),
);
check(
  "ข้อ 476.5 ค่าตั้งดึงปกจากทุกเว็บ (ตั้งต้นเปิด) ไล่ครบทุกเว็บเมื่อเปิด เว็บที่ปิดไม่เอาปก",
  has(st, "jav_cover_collect: true,") &&
    has(st, "pub jav_cover_skip: Vec<String>,") &&
    has(fe, "!(collect && !quick)") &&
    has(fe, "m.cover_url.clear();") &&
    has(fh, "let on = |site: &str| !skip.iter().any(|s| s == site);"),
);
check(
  "ข้อ 476.2 หน้าต่างเทียบรูปมีแบบทั้งหมด วางทุกรูปข้างกัน",
  rd("src/components/ImageCompare.tsx").includes('data-icmp-mode="all"') &&
    rd("src/pages/settings/JavCoverCands.tsx").includes('start="all"'),
);
check(
  "ข้อ 476 แบ่ง covers.rs ไม่เกิน 450 บรรทัด ตัวเรียนวิธีครอปไป covers_learn.rs เทสในไฟล์ไป covers_tests.rs",
  cvr.split("\n").length < 450 &&
    rd(J + "covers_learn.rs").includes("pub async fn jav_crop_learn_folder") &&
    lib.includes("app::javmeta::covers_learn::jav_crop_learn_folder") &&
    !cvr.includes("mod tests {"),
);
check(
  "ข้อ 476 เทส Rust ของตัวเลือกปกกับตัวรวมรายการปก",
  [
    "fn ext_from_url",
    "fn sha_is_hex_and_byte_exact",
    "fn group_merges_only_identical_bytes",
    "fn biggest_without_watermark_wins",
  ].every((x) => rd(J + "covers_cands_tests.rs").includes(x)) &&
    rd(J + "merge_tests.rs").includes("fn cover_sources_keep_every_site_and_merge_same_url"),
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
