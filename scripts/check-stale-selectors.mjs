// หาตัวตรวจที่ยังหาปุ่มหรือช่องซึ่งไม่มีในโปรแกรมแล้ว รันก่อนปล่อยตัวตรวจชุดใหญ่ (BUGS ข้อ 824.1)
// ใช้: node scripts/check-stale-selectors.mjs [check-ชื่อ.mjs…]  ไม่ใส่ชื่อ = ทุกตัว · อ่านไฟล์อย่างเดียว ไม่กี่วินาที
// ดูสองอย่าง ① ป้าย data-* ที่ตัวตรวจหา ยังอยู่ใน src ไหม ② ฟังก์ชันทดสอบ window.__* ที่เรียก ยังอยู่ไหม
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const src = walk("src")
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

// ของที่ตั้งใจหาให้ไม่เจอ (ตรวจว่าปุ่มเก่าหายไปแล้ว) หรือเป็นทางเลือกสำรองของปุ่มที่มีอยู่ · ตัวตรวจ : ของ
const OK = {
  "check-actress-alias.mjs": ["[data-movie-id]"],
  "check-audit-482b.mjs": ["__sheetSaved"],
  "check-audit146-158-real.mjs": ["[data-tid]"],
  "check-audit161.mjs": ["[data-trk-kind]", "[data-qitem]", "__brDone"],
  "check-bugs163.mjs": ["__playedWith"],
  // ป้ายของหน้าลองกล่องดีวีดี อยู่ docs/mockups/dvd-box.html ไม่ได้อยู่ใน src
  "check-dvd-box.mjs": ["[data-face]", "[data-ic]", "__ready", "__dvd"],
  // ปุ่มที่ --red เสียบเองให้เห็นว่ามีปุ่มที่ตัวตรวจไม่ได้กด
  "check-encode-shelf.mjs": ["[data-es-forgotten]"],
  "check-framegrab-names.mjs": ["__lastSaveReq"],
  "check-framegrab.mjs": ["__fxOverBase"],
  "check-graph.mjs": ["[data-lanegrip]"],
  "check-imgconv.mjs": ["[data-icv-use-se]", "[data-icv-use-se2]", "[data-subpage]"],
  // ตัวสลับคำตอบของหน้าจำลอง อยู่ docs/mockups/theme-live-app.html ไม่ได้อยู่ใน src
  "check-jav-info.mjs": ["__fxOver"],
  // ชื่อป้ายต่อจากตัวแปรใน SetJavFields.tsx (data-jav-${mark}-site) ค้นในโค้ดตรง ๆ ไม่เจอ
  "check-jav-site-skip-live.mjs": ["[data-jav-ask-site]"],
  // ชื่อป้ายต่อจากตัวแปรใน CoverPickBox.tsx (data-${mark}-pickmode)
  "check-jav-cover-cands.mjs": ["[data-jcov-pickmode]", "[data-jcov-pickall]"],
  "check-shelf-scan-live.mjs": ["[data-shelf-pickmode]", "[data-shelf-pickall]"],
  // อยู่ในหน้าตัวแทนของตัวตรวจเอง scripts/check-lab/stand-in*.mjs
  "check-lab.mjs": ["[data-key]"],
  "check-encode-worth.mjs": ["[data-worth-list]", "[data-key]"],
  "check-line-stats-ui.mjs": ["[data-lines-total]", "[data-lines-since]", "[data-lines-app]", "[data-lines-commits]"],
  "check-lines-wave-real.mjs": ["[data-lines-last]"],
  "check-marks.mjs": ["[data-nomarks]"],
  "check-mpvplay.mjs": ["[data-se-aud-track]"],
  "check-ocr.mjs": ["[data-ocr-only]", "[data-ocr-onlyflag]"],
  "check-rangepeek.mjs": ["[data-gempty-scenes]"],
  "check-rename-watch-real.mjs": ["__watchClose"],
  "check-stage7.mjs": ["[data-jpgq-input]"],
  "check-statgo.mjs": ["[data-check-running]"],
  "check-subchap.mjs": ["[data-subtitle-go-av]", "[data-convbtn]", "[data-trk-table]"],
  "check-subprefs.mjs": ["[data-subplayer-set]", "[data-subtitle-go-av]", "[data-ocr-opening]"],
  "check-switch-reload.mjs": ["[data-bvchoose]", "[data-brchoose]"],
};
/** ช่องทางที่ระบบจำลองหน้าเว็บเป็นคนสร้าง ไม่ได้อยู่ใน src · __enc มาจาก check-encode/sim.mjs ที่ตัวตรวจอื่นยืมใช้ · __see มาจาก check-encode-picture/in-page.mjs · __measure มาจาก check-encode/measure.mjs · __scene มาจาก check-scene/sim.mjs · __join มาจาก check-scene-join/sim.mjs · __tag มาจาก check-tagging/sim.mjs · __aim กับ __worth มาจาก in-page.mjs ของ check-encode-score กับ check-encode-worth */
const SIM = new Set([
  "__emit",
  "__enc",
  "__see",
  "__measure",
  "__scene",
  "__join",
  "__cmp",
  "__lab",
  "__labAsked",
  "__aim",
  "__worth",
  "__tag",
]);

const names = process.argv.slice(2);
const files = names.length ? names : readdirSync("scripts").filter((f) => /^check-.*\.mjs$/.test(f));
let bad = 0;
for (const f of files) {
  if (f === "check-stale-selectors.mjs") continue;
  // ตัวตรวจที่แบ่งเป็นส่วนในโฟลเดอร์ชื่อเดียวกัน อ่านทุกส่วนด้วย (แบ่งไฟล์ BUGS ข้อ 936)
  const parts = (() => {
    try {
      return walk(join("scripts", f.replace(/\.mjs$/, ""))).filter((x) => x.endsWith(".mjs"));
    } catch {
      return [];
    }
  })();
  const text = [join("scripts", f), ...parts]
    .map((x) => readFileSync(x, "utf8"))
    .join("\n")
    .replace(/^\s*\/\/.*$/gm, "");
  const miss = new Set();
  for (const [, a] of text.matchAll(/\[(data-[a-z0-9-]+)/g)) {
    // ป้ายที่ตัวตรวจติดเอง ไม่นับ
    const own =
      text.includes(`setAttribute('${a}`) ||
      text.includes(`setAttribute("${a}`) ||
      text.includes(`dataset.${camel(a.slice(5))} =`);
    if (!src.includes(a) && !src.includes(`dataset.${camel(a.slice(5))}`) && !own) miss.add(`[${a}]`);
  }
  for (const [, w] of text.matchAll(/window\.(__[A-Za-z]\w*)/g)) {
    const own = new RegExp(`window\\.${w}\\s*(=[^=]|\\?\\?=)`).test(text) || text.includes(`exposeFunction("${w}"`);
    if (!new RegExp(`\\b${w}\\b`).test(src) && !own && w !== "__TAURI_INTERNALS__" && !SIM.has(w)) miss.add(w);
  }
  for (const x of OK[f] ?? []) miss.delete(x);
  if (miss.size) {
    bad++;
    console.log(`❌ ${f}  ${[...miss].join(" ")}`);
  }
}
console.log(bad ? `เก่าไม่ทันโปรแกรม ${bad} จาก ${files.length} ตัว` : `✅ ${files.length} ตัว หาของที่มีอยู่จริงในโปรแกรมครบ`);
process.exit(bad ? 1 : 0);
