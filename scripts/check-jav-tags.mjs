// ตัวตรวจแท็กคลังหนังผู้ใหญ่ (BUGS ข้อ 584.145 584.149 · แผน docs/PLAN-2026-12-15-รวมแท็ก.md)
// รันตรรกะจริงของ src/lib/tagGroups.ts กับชุดตั้งต้น src/lib/tagSeed.json แล้วเช็กว่าหน้าจอกับฝั่ง Rust ต่อสายครบ
// ใช้: node --experimental-strip-types scripts/check-jav-tags.mjs · ไม่ต้องเปิดโปรแกรม
// พิสูจน์แดง: ก่อนทำงานนี้ tagGroups.ts ไม่มี ตัวตรวจล้มตั้งแต่บรรทัด import
import { javCss } from "./lib/css-parts.mjs";
import { readFileSync } from "node:fs";
import { flat } from "./lib/flat.mjs";
import * as T from "../src/lib/tagGroups.ts";

const rd = (p) => {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return "";
  }
};
const seed = JSON.parse(rd("src/lib/tagSeed.json"));
const results = [];
const check = (name, ok) => results.push([name, !!ok]);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

T.setTagConfig({ groups: seed, manual: {}, hiddenFor: {} });
let cfg = T.tagConfig();

// ── ตรรกะ ──
check(
  "ชุดตั้งต้นมีอย่างน้อย 150 แท็ก ทุกแท็กมีความหมายและหมวดที่รู้จัก (BUGS ข้อ 584.158)",
  seed.length >= 150 && seed.every((g) => g.meaning.trim() && T.TAG_CATS.some((c) => c.id === g.cat)),
);
check(
  "ทุกหมวดมีแท็ก ฝั่งตะวันตกมี (Teen Latina Gangbang Cuckold Casting)",
  T.TAG_CATS.every((c) => seed.some((g) => g.cat === c.id)) &&
    ["Teen (18+)", "Latina", "Gangbang", "Cuckold", "Casting"].every((n) => seed.some((g) => g.name === n)),
);
const owner = new Map();
let dupWord = "";
for (const g of seed)
  for (const w of [g.name, ...g.words]) {
    const k = T.normTag(w);
    if (owner.has(k) && owner.get(k) !== g.name) dupWord = w;
    owner.set(k, g.name);
  }
check("คำเดียวอยู่ได้แท็กเดียวในชุดตั้งต้น" + (dupWord ? ` (ซ้ำ ${dupWord})` : ""), !dupWord);
check(
  "Anal Sex Anal Play アナル รวมเป็น Anal ตัวเดียว",
  eq(T.shownTags(["Anal Sex", "anal  play", "アナル"], "X-1"), ["Anal"]),
);
check(
  "3P, 4P กับ Threesome / Foursome เป็นแท็กเดียว",
  eq(T.shownTags(["3P, 4P", "Threesome / Foursome"], "X-1"), ["Threesome / Foursome"]),
);
check("แท็กที่ไม่อยู่กลุ่มคงชื่อเดิม", eq(T.shownTags(["Daydreamers"], "X-1"), ["Daydreamers"]));
check(
  "แท็กที่ซ่อนทั้งคลัง (4K Hi-Def) ไม่ขึ้นในตัวกรอง แต่ยังอยู่ในรายการของเรื่อง",
  eq(T.shownTags(["4K", "Hi-Def", "Creampie"], "X-1"), ["Creampie"]) && T.tagViews(["4K"], "X-1")[0]?.hidden === true,
);
T.setTagConfig(T.withManual(cfg, "avop-167", "DP", true));
cfg = T.tagConfig();
check(
  "แท็กที่ใส่เองผูกกับรหัส ไม่สนตัวพิมพ์",
  eq(T.shownTags(["Anal Sex"], "AVOP-167"), ["Anal", "DP"]) && eq(T.shownTags(["Anal Sex"], "SSIS-001"), ["Anal"]),
);
check(
  "แท็กที่ใส่เองติดป้าย manual",
  T.tagViews([], "AVOP-167").some((v) => v.name === "DP" && v.manual),
);
T.setTagConfig(T.withHiddenFor(cfg, "AVOP-167", "Anal", true));
cfg = T.tagConfig();
check(
  "ซ่อนแท็กของเว็บเฉพาะเรื่อง เรื่องนั้นไม่ขึ้น เรื่องอื่นยังขึ้น ข้อมูลเว็บยังอยู่ในรายการ",
  eq(T.shownTags(["Anal Sex"], "AVOP-167"), ["DP"]) &&
    eq(T.shownTags(["Anal Sex"], "SSIS-001"), ["Anal"]) &&
    T.tagViews(["Anal Sex"], "AVOP-167").some((v) => v.name === "Anal" && v.off),
);
T.setTagConfig(T.withManual(cfg, "AVOP-167", "Anal", true));
cfg = T.tagConfig();
check("ใส่เองแท็กที่ซ่อนไว้ เลิกซ่อนให้เอง", T.shownTags(["Anal Sex"], "AVOP-167").includes("Anal"));
T.setTagConfig(T.withManual(cfg, "AVOP-167", "DP", false));
cfg = T.tagConfig();
check("เอาแท็กที่ใส่เองออกได้", !T.shownTags([], "AVOP-167").includes("DP"));
T.setTagConfig(T.withWord(cfg, "Daydreamers", "Anal"));
cfg = T.tagConfig();
check("รวมคำเข้าแท็กที่มี", eq(T.shownTags(["Daydreamers"], "X-1"), ["Anal"]));
T.setTagConfig(T.withWord(cfg, "Daydreamers", "Fantasy"));
cfg = T.tagConfig();
check(
  "ย้ายคำไปแท็กอื่น ออกจากแท็กเดิม ไม่มีแท็กชื่อนี้สร้างใหม่",
  eq(T.shownTags(["Daydreamers"], "X-1"), ["Fantasy"]) &&
    !cfg.groups.find((g) => g.name === "Anal").words.includes("Daydreamers"),
);
T.setTagConfig(T.withoutGroup(cfg, "Fantasy"));
cfg = T.tagConfig();
check("ลบแท็กแล้วคำเดิมของเว็บกลับมา", eq(T.shownTags(["Daydreamers"], "X-1"), ["Daydreamers"]));
const sug = (title, tags = []) => T.suggestTags(title, T.tagViews(tags, "X-9")).map((g) => g.name);
check("แนะนำ DP จากชื่อเรื่องญี่ปุ่นที่มี 2穴", sug("美少女と2穴同時セックス").includes("DP"));
check(
  "ไม่แนะนำแท็กที่เรื่องมีแล้ว",
  !sug("中出し解禁", ["Creampie"]).includes("Creampie") && sug("中出し解禁").includes("Creampie"),
);
{
  // แท็กที่ซ่อนเฉพาะเรื่องไว้ไม่แนะนำกลับมา (Gemini รอบสอง BUGS ข้อ 584.239)
  const keep = T.tagConfig();
  T.setTagConfig(T.withHiddenFor(keep, "X-9", "Creampie", true));
  check("ไม่แนะนำแท็กที่กดซ่อนเฉพาะเรื่องไว้", !sug("中出し解禁", ["Creampie"]).includes("Creampie"));
  T.setTagConfig(keep);
}
check(
  "คำญี่ปุ่นที่มีอักษรอังกฤษปน (M男) เจอในชื่อเรื่องที่เขียนตัวเล็ก m男 (Gemini ชุดแรก BUGS ข้อ 588.2)",
  sug("ドラマ m男 作品").includes("Masochist Man"),
);
check("ไม่แนะนำจากชื่อภาษาอังกฤษ (พี่กัน แต่ต้องดูจากชื่อญี่ปุ่น)", sug("Creampie Anal DP Special").length === 0);
check(
  "ไม่แนะนำแท็กที่ซ่อนทั้งคลัง",
  !sug("4K ハイビジョン 単体作品").some((n) => ["4K", "Hi-Def", "Featured Actress"].includes(n)),
);
check(
  "ข้อเสนอ Gemini (BUGS ข้อ 584.164) Solo ไม่อยู่ Masturbation กันปนกับนักแสดงนำคนเดียว",
  eq(T.shownTags(["Solo"], "X-1"), ["Solo"]) && eq(T.shownTags(["Solo Female"], "X-1"), ["Masturbation"]),
);
check(
  "ข้อเสนอ Gemini แท็กใหม่กับคำพ้องใหม่ตรงกลุ่ม",
  eq(T.shownTags(["素股", "痴漢", "Big Breasts", "超乳", "配信専用"], "X-1"), [
    "Intercrural",
    "Molestation",
    "Big Tits",
    "Huge Tits",
  ]),
);
check(
  "ไม่มีคำที่ซ้ำชื่อหลักแบบตัวพิมพ์ต่าง (KIMONO กับ Kimono)",
  seed.every((g) => !g.words.some((w) => w.toLowerCase() === g.name.toLowerCase())),
);
check(
  "แท็กข้ามเพศ (BUGS ข้อ 584.175) Transsexual Shemale ニューハーフ Anal Sex (TS) เป็นแท็กเดียว Debut Production Cross Dressing เข้าแท็กเดิม",
  eq(T.shownTags(["Transsexual", "Shemale", "ニューハーフ", "Anal Sex (TS)"], "X-1"), ["Transsexual"]) &&
    eq(T.shownTags(["Debut Production", "Cross Dressing"], "X-1"), ["Debut", "Cross Dresser"]),
);
check(
  "คำแท็กจากเว็บญี่ปุ่น (BUGS ข้อ 584.177) รู้จักครบ ซ่อนคำข้อมูลตัวสินค้า",
  eq(
    T.shownTags(
      [
        "巨乳・爆乳",
        "立ちバック",
        "背面騎乗位",
        "美脚",
        "ハーフ美女",
        "生姦",
        "フルHDムービー",
        "オールセックス",
        "店長オススメ動画",
      ],
      "X-1",
    ),
    ["Big Tits", "Doggystyle", "Cowgirl", "Beautiful Legs", "Half Japanese", "Bareback"],
  ),
);
check(
  "แท็กรวมทุกเว็บในตัวรวม ไม่สนตัวพิมพ์ (BUGS ข้อ 584.180)",
  /for tag in &m\.tags \{/.test(rd("src-tauri/src/app/javmeta/merge.rs")) &&
    /super::tags::norm\(x\) == k/.test(rd("src-tauri/src/app/javmeta/merge.rs")) &&
    /fn tags_union_across_sites/.test(rd("src-tauri/src/app/javmeta/merge_tests.rs")),
);
check("Gonzo แยกจาก POV", eq(T.shownTags(["ハメ撮り", "主観"], "X-1"), ["Gonzo", "POV"]));
check("ป้ายแนะนำไม่ใช้คำญี่ปุ่นตัวเดียว (คำเดียวตรงมั่ว)", /\[\.\.\.w\.trim\(\)\]\.length >= 2/.test(rd("src/lib/tagGroups.ts")));
// ตัวอัปเกรดชุดตั้งต้นรุ่นเก่า
const old = {
  groups: [
    { name: "POV", meaning: "เดิม", words: ["Gonzo", "ハメ撮り"], hidden: false },
    { name: "แท็กของฉัน", meaning: "ตั้งเอง", words: ["Daydreamers", "中出し"], hidden: false },
  ],
  manual: { "AVOP-167": ["DP"] },
  hiddenFor: { "SSIS-001": ["Anal"] },
};
const up = T.upgradeTags(old, seed);
check(
  "อัปเกรดรุ่นเก่า ได้ชุดใหม่ครบ แยก Gonzo รุ่นเป็นล่าสุด",
  up.seedVer === T.SEED_VER &&
    up.groups.length === seed.length + 1 &&
    up.groups.find((g) => g.name === "Gonzo")?.words.includes("ハメ撮り"),
);
check(
  "อัปเกรดคงแท็กที่สร้างเอง ตัดคำที่ชุดใหม่ใช้แล้วออก คงแท็กใส่เองกับซ่อนเฉพาะเรื่อง",
  eq(up.groups.find((g) => g.name === "แท็กของฉัน")?.words, ["Daydreamers"]) &&
    eq(up.manual, old.manual) &&
    eq(up.hiddenFor, old.hiddenFor),
);
check("รุ่นล่าสุดแล้วไม่อัปเกรดซ้ำ", T.upgradeTags(up, seed) === up);
check(
  "ตัวโหลดค่าตั้งเรียกตัวอัปเกรดเมื่อรุ่นเก่า",
  /\(jt\.seedVer \?\? 1\) < SEED_VER/.test(rd("src/lib/settings.tsx")) &&
    /upgradeTags\(jt, tagSeed/.test(rd("src/lib/settings.tsx")),
);
check(
  "รุ่นชุดตั้งต้นสองฝั่งตรงกัน",
  new RegExp(`pub const SEED_VER: u32 = ${T.SEED_VER};`).test(rd("src-tauri/src/app/javmeta/tags.rs")) &&
    /pub seed_ver: u32/.test(rd("src-tauri/src/app/javmeta/tags.rs")) &&
    /pub cat: String/.test(rd("src-tauri/src/app/javmeta/tags.rs")),
);
check(
  "จัดกลุ่มตามหมวด ดรอปดาวน์กรอง หน้าต่างรวม หน้าต่างเลือก ตารางตั้งค่า ช่องเลือกหมวด",
  /group: catLabel\(groupOf\(t\)\?\.cat\)/.test(rd("src/pages/shelf/useJavFilterOpts.ts")) &&
    /group: catLabel\(g\.cat\)/.test(rd("src/pages/shelf/JavTagChips.tsx")) &&
    /data-jav-tag-cat/.test(rd("src/pages/shelf/JavTagPick.tsx")) &&
    /data-jav-tags-cat/.test(rd("src/pages/settings/SetJavTags.tsx")) &&
    /TAG_CATS\.map/.test(rd("src/pages/settings/SetJavTagEdit.tsx")),
);
T.setTagConfig(undefined);
check("ไม่มีค่าตั้งแท็ก แท็กเว็บขึ้นตามเดิม ไม่ล้ม", eq(T.shownTags(["Anal Sex"], "X-1"), ["Anal Sex"]));

// ── ต่อสาย ──
const chips = flat(rd("src/pages/shelf/JavTagChips.tsx")),
  parts = rd("src/pages/shelf/JavParts.tsx"),
  pick = rd("src/pages/shelf/JavTagPick.tsx");
const bar = rd("src/pages/shelf/JavFilterBar.tsx") + rd("src/pages/shelf/useJavFilterOpts.ts"),
  shelf = rd("src/pages/shelf/useJavShelf.ts")
    .replace(/\s+/g, " ")
    .replace(/, ([\])])/g, "$1"),
  page = rd("src/pages/shelf/useShelfPage.ts") + rd("src/pages/shelf/ShelfDetail.tsx");
const setT = flat(rd("src/pages/settings/SetJavTags.tsx") + rd("src/pages/settings/JavTagBar.tsx")),
  setA = rd("src/pages/settings/SetAdult.tsx"),
  menus = rd("src/lib/ctxMenuList.ts"),
  labels = rd("src/lib/ctxLabels.json");
const rs = rd("src-tauri/src/app/javmeta/tags.rs"),
  store = rd("src-tauri/src/app/store.rs"),
  sets = rd("src/lib/settings.tsx"),
  dd = rd("src/components/dropdown/DdMenu.tsx");
check("หน้ารายละเอียดใช้ชิปแท็กใหม่", /<JavTagChips meta=\{meta\}/.test(parts) && !/meta\?\.tags\.map/.test(parts));
check("ชิปแท็กชี้แล้วเห็นความหมายกับคำเดิมของเว็บ", /v\.meaning, v\.manual \? "ใส่เอง" : `จากเว็บ \$\{v\.web\.join/.test(chips));
check(
  "แท็กแนะนำจากชื่อเรื่องเป็นป้ายจาง กดแล้วใส่เอง",
  /suggestTags\(p\.meta\.titleOrig/.test(chips) &&
    /data-jav-chip-tip/.test(chips) &&
    /withManual\(cfg\(\), code, g\.name, true\)/.test(chips),
);
check(
  "ปุ่มเพิ่มแท็กมีไอคอน ไม่มีรหัสจางพร้อมเหตุผล",
  /<IcPlus size=\{11\} \/>แท็ก/.test(chips) && /noCode \?\? "เลือกแท็ก/.test(chips),
);
check(
  "คลิกขวาชิปแท็กมีห้าข้อ กรอง รวม ซ่อนทั้งคลัง ซ่อนเฉพาะเรื่อง เอาที่ใส่เองออก",
  ["tagFilter", "tagMerge", "tagHideAll", "tagHideHere", "tagRemoveMine"].every(
    (k) => chips.includes(`L("${k}")`) && labels.includes(`"${k}"`),
  ) && /id: "javTag"/.test(menus),
);
check(
  "หน้าต่างเลือกแท็ก ติ๊กออกแท็กเว็บเป็นซ่อนเฉพาะเรื่อง",
  /manual \? save\(withManual, name, on\) : save\(withHiddenFor, name, !on\)/.test(pick),
);
check(
  "ตัวกรองและช่องค้นหาใช้แท็กที่รวมแล้ว",
  /shownTags\(x\?\.tags, x\?\.code\)\.includes\(f\.tag\)/.test(shelf) &&
    /\.\.\.shownTags\(x\.tags, x\.code\)\]/.test(shelf),
);
check(
  "กรองใหม่เมื่อแก้แท็ก (javTags อยู่ในตัวบอกคำนวณใหม่)",
  /javFavs, javTags\]/.test(shelf) && /javTags: settings\?\.javTags/.test(page),
);
check(
  "ดรอปดาวน์กรองแท็กนับตามแท็กรวม ชี้แล้วเห็นความหมาย",
  /shownTags\(map\[m\.id\]\?\.tags, map\[m\.id\]\?\.code\)/.test(bar) &&
    /hint: groupOf\(t\)\?\.meaning/.test(bar) &&
    /o\.off \|\| o\.hint/.test(dd),
);
check(
  "หน้าตั้งค่ามีการ์ดแท็ก ตาราง แท็กที่ยังไม่อยู่กลุ่ม สร้าง แก้ ลบ เลือกเรื่อง",
  /<SetJavTags movies=/.test(rd("src/pages/settings/SetAdultPages.tsx")) &&
    !/SetJavTags/.test(setA) &&
    [
      "data-jav-tags-table",
      "data-jav-tags-loose",
      "data-jav-tag-new-group",
      "data-jav-tag-edit-open",
      "data-jav-tag-del",
      "data-jav-tag-pick-movies",
    ].every((a) => setT.includes(a)),
);
check(
  "คำที่นับเป็นแท็กแสดงทีละป้าย ไม่คั่นจุลภาค (3P, 4P เคยปนกับคำอื่น)",
  /className="javtag-word"/.test(setT) && !/g\.words[^\n]*\.join\(", "\)/.test(setT),
);
check(
  "ลบแท็กถามก่อน",
  /act\("del", g\)/.test(setT) && /a === "del"\) setDel\(g\)/.test(setT) && /data-jav-tag-del-yes/.test(setT),
);
check(
  "ป้ายแนะนำใช้คลาส suggest ไม่ใช่ tip (tip ชนกล่องอธิบายของ graph.css ป้ายลอยไปมุมบนจอ)",
  /className="javchip suggest"/.test(chips) && !/javchip tip/.test(chips) && /\.javchip\.suggest \{/.test(javCss()),
);
check(
  "หน้าต่างแก้แท็ก คำทีละป้าย ไม่หั่นด้วยจุลภาค (3P, 4P เคยถูกหั่นเป็นสองคำตอนบันทึก)",
  /function WordList/.test(rd("src/pages/settings/SetJavTagEdit.tsx")) &&
    !/split\(words\)/.test(rd("src/pages/settings/SetJavTagEdit.tsx")),
);
check(
  "ป้ายแนะนำไม่มี ? ท้าย (BUGS ข้อ 584.157 พี่กัน เอาแบบนี้ดีกว่า)",
  /data-jav-chip-tip=\{g\.name\}>\+ \{g\.name\}<\/button>/.test(chips) && !/\{g\.name\}\?<\/button>/.test(chips),
);
check(
  "แท็กอยู่กรอบของตัวเอง ไม่ปนกับชิปนักแสดงค่าย (BUGS ข้อ 584.159)",
  /className="javtagbox"/.test(chips) &&
    /\.javtagbox \{ border:/.test(javCss()) &&
    /<MakerChips[^\n]*\}\s*\{\/\* แท็กในกรอบของตัวเอง[^\n]*\n\s*\{meta && <JavTagChips/.test(parts),
);
check(
  "ปุ่มหัวกรอบดูแท็กคุณภาพชั่วคราว ไม่บันทึกค่าตั้ง ค่าเริ่มต้นตามสวิตช์ มีไอคอน (BUGS ข้อ 584.159 584.172)",
  /data-jav-tag-hideq/.test(chips) &&
    /<IbEye size=\{13\} \/>/.test(chips) &&
    /onClick=\{\(\) => setPeek\(!hideQ\)\}/.test(chips) &&
    /const hideQ = peek \?\? !tagConfig\(\)\.qualityShown;/.test(chips) &&
    !/hideQuality/.test(chips),
);
check(
  "สวิตช์ในหน้าตั้งค่า ซ่อนแท็กคุณภาพเป็นค่าเริ่มต้น เก็บทั้งสองฝั่ง (BUGS ข้อ 584.172)",
  /data-jav-tag-quality-switch/.test(setT) &&
    /on=\{!t\.qualityShown\}/.test(setT) &&
    /pub quality_shown: bool/.test(rs) &&
    /quality_shown: false/.test(rs) &&
    /qualityShown\?: boolean/.test(rd("src/lib/tagGroups.ts")),
);
check("ค่าตั้งเดิมไม่มีเลขรุ่น นับเป็นรุ่น 1 ฝั่ง Rust", /#\[serde\(default = "seed_ver_before_field"\)\]/.test(rs));
check(
  "ปุ่มซ่อนแท็กคุณภาพสองสถานะกว้างเท่ากัน ข้อความซ้อนช่องเดียว ไม่ตั้งความกว้างตายตัว (BUGS ข้อ 584.167)",
  /className="javtagbox-qlbl"/.test(chips) &&
    /\.javtagbox-qlbl > span \{ grid-area: 1 \/ 1;/.test(javCss()) &&
    !/\.javtagbox-q \{[^}]*width:/.test(javCss()),
);
check("ค่าตั้งส่งให้ตัวจัดแท็กกลาง", /setTagConfig\(settings\?\.javTags\)/.test(sets));
check(
  "ฝั่ง Rust อ่านชุดตั้งต้นไฟล์เดียวกัน มีช่องใส่เองกับซ่อนเฉพาะเรื่อง",
  /include_str!\("\.\.\/\.\.\/\.\.\/\.\.\/src\/lib\/tagSeed\.json"\)/.test(rs) &&
    /pub hidden_for:/.test(rs) &&
    /pub manual:/.test(rs) &&
    /pub hints:/.test(rs),
);
check(
  "ค่าตั้งฝั่ง Rust มีช่อง jav_tags (ช่องที่ไม่มีในโครง Rust หายตอนบันทึก)",
  /pub jav_tags: crate::app::javmeta::tags::JavTags/.test(store),
);
check(
  "ส่งออก .nfo ใช้แท็กที่รวมแล้ว",
  /meta\.tags = tags::canon\(&meta\.tags, &meta\.code, &g\.jav_tags\)/.test(
    rd("src-tauri/src/app/javmeta/meta_cmd.rs"),
  ),
);

let bad = 0;
for (const [name, ok] of results) {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}`);
}
console.log(`\nผ่าน ${results.length - bad} จาก ${results.length}`);
process.exit(bad ? 1 : 0);
