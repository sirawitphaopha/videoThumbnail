// ตัวตรวจดึงประวัตินักแสดงทุกคน (BUGS ข้อ 584.119) กับเว็บ av-wiki (ข้อ 584.131) · อ่านซอร์ส ไม่ต้องเปิดโปรแกรม
// พี่กัน "เอาตามเธอ เเต่ไม่เอาบันทึกอัตโนมัต มันต้องมี popup ขึ้นมาเหมือนหน้าดึงต่างๆ" · ตรรกะฝั่ง Rust อยู่ actress_profile_bulk_tests.rs fetch_avwiki_tests.rs
import { javCss } from "./lib/css-parts.mjs";
import { flat } from "./lib/flat.mjs";
import { existsSync, readFileSync } from "node:fs";
const rd = (p) => {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return "";
  }
};
// หน้าต่างดึงหลายคนกับหน้าต่างตรวจทีละคนแบ่งเป็นไฟล์ตามหน้าที่แล้ว (BUGS ข้อ 841)
const all = (...names) => names.map((n) => flat(rd(`src/pages/shelf/${n}`))).join("\n");
const ui = all(
    "JavProfileBulk.tsx",
    "JavBulkActions.tsx",
    "JavBulkRow.tsx",
    "JavBulkAskClose.tsx",
    "profileBulkRows.ts",
    "useBulkRun.ts",
    "profileBulkSave.ts",
  ),
  bar = flat(rd("src/pages/shelf/JavActressBar.tsx")),
  rs = rd("src-tauri/src/app/javmeta/actress_profile_bulk.rs");
const main = flat(rd("src/pages/shelf/JavMainNames.tsx")),
  prof = all("JavActressProfile.tsx", "JavActressBox.tsx", "useActressFetch.ts"),
  rev = all("JavProfileReview.tsx", "JavProfileKana.tsx", "profileFields.ts", "profileSave.ts"),
  rn = rd("src-tauri/src/app/javmeta/actress_rename.rs"),
  parse = rd("src-tauri/src/app/javmeta/actress_profile.rs");
const tools = rd("src/browser/WebTools.tsx"),
  bcss = rd("src/styles/browserbar.css"),
  css = javCss(),
  ord = rd("src/lib/actressOrder.ts"),
  nm = rd("src-tauri/src/app/javmeta/names.rs"),
  no = rd("src-tauri/src/app/javmeta/names_order.rs");
const lib = rd("src-tauri/src/commands.rs"),
  api = rd("src/lib/api/jav.ts"),
  more = rd("src-tauri/src/app/javmeta/fetch_more.rs"),
  merge = rd("src-tauri/src/app/javmeta/merge.rs"),
  sites = rd("src/pages/settings/SetJavFields.tsx"),
  health = rd("src-tauri/src/app/javmeta/site_health.rs");
// ขั้นตอนดึงหนึ่งคนย้ายไปตัวกลาง profileFetch.ts ใช้ร่วมกับปุ่มดึงของคนเดียว (BUGS ข้อ 584.210)
const pf = rd("src/lib/profileFetch.ts"),
  one = prof;
const checks = [
  [
    "ปุ่มดึงประวัติทุกคนบนหน้านักแสดง ข้างปุ่มดึงรูป มีไอคอน นับคนที่ยังไม่มีประวัติ",
    /<FetchAllProfiles names=\{p\.names\}/.test(bar) &&
      /<IcDownload size=\{14\} \/>ดึงประวัตินักแสดง \(\{todo\.length\}\)/.test(ui),
  ],
  [
    "ไม่บันทึกเอง บันทึกเฉพาะคนที่ติ๊กตอนกดปุ่มบันทึก",
    /const picked = rows\.filter\(\(r\) => r\.pick && r\.profile\)/.test(ui) &&
      /for \(const r of picked\) \{\s*if \(!r\.profile\) continue;/.test(ui) &&
      /await javApi\.actressProfileSave\(key, r\.keys \? mergePicked\(saved\[key\], r\.profile, new Set\(r\.keys\)\) : r\.profile\)/.test(
        ui,
      ) &&
      (ui.match(/actressProfileSave/g) ?? []).length === 1,
  ],
  [
    "ชื่อตรง ชื่อเก่า หรือแค่ลำดับสลับ ติ๊กไว้ให้ก่อน ที่เหลือไม่ติ๊ก (ข้อ 584.185 584.189)",
    /const SURE: NameVerdict\[\] = \["ok", "alias", "swapped"\]/.test(ui) &&
      /pick: !!url \|\| SURE\.includes\(v\)/.test(ui) &&
      /aliasRomans\(s\.profile\)/.test(ui),
  ],
  [
    "ลำดับชื่อสลับ บันทึกแล้วเรียงนามสกุลก่อนทั้งคลัง ไม่ใส่ชื่อเดิมเป็นชื่ออื่น (ข้อ 584.189)",
    /order: v === "swapped" \? s\.profile\.roman\.trim\(\) \|\| flip\(r\.name\)/.test(ui) &&
      /fixOrderStep\(r\.name, key, r\.profile\.kanji, cur\)/.test(ui) &&
      !/withAlias/.test(ui) &&
      !/ใช้ลำดับของเว็บ/.test(ui) &&
      /fixOrderStep\(who, key, got\.kanji, cur\)/.test(rev) &&
      /photos: p\.javActressPhotos, favs: p\.javFavActresses \}/.test(ord) &&
      !/javActressAliases/.test(ord),
  ],
  [
    "ตารางลำดับชื่อใช้ตอนดึงเรื่องใหม่ และแก้ทุกเรื่องในคลัง (ข้อ 584.189)",
    /names_order::apply\(&mut m\.actresses, &order\)/.test(nm) &&
      /store\.edit_all\(/.test(no) &&
      (lib.match(/names_order::jav_actress_set_order/g) ?? []).length === 1,
  ],
  [
    "ปุ่มปิดมีไอคอน ผ่านตัวถามก่อนปิด (ข้อ 584.183)",
    /onClose=\{close\}/.test(ui) && /onClick=\{p\.onClose\} data-jav-prof-close><IcClose size=\{12\} \/>ปิด/.test(ui),
  ],
  [
    "ไม่เหลือคนให้ดึง ปุ่มเป็น ดึงครบแล้ว กดไม่ได้ (ข้อ 584.181)",
    /const pending = rows\.filter\(canFetch\);/.test(ui) &&
      /canFetch = \(r: Row\) => r\.state === "wait" \|\| r\.state === "err";/.test(ui) &&
      /const done = !pending\.length;/.test(ui) &&
      /aria-disabled[^>]*data-done><IbTick size=\{13\} \/>ดึงครบแล้ว/.test(ui),
  ],
  [
    "ผลค้นหาทุกแถวลิงก์หน้าเดียวกันคือคนเดียว พาไปหน้านั้น ตัด / ท้ายชื่อก่อนเทียบ (浅海なみ ข้อ 584.185)",
    /urls\.length === 1 \? urls\[0\]/.test(rs) && /const clean = /.test(rs),
  ],
  [
    "ตัวอ่านเก็บชื่อเล่น ชื่ออื่นพร้อมป้าย ช่วงที่เล่นทุกช่วง วันเดบิวต์ ราศี ไม่เก็บงานอดิเรก",
    /field\(html, "愛称"\)/.test(parse) &&
      /p\.periods = parse_periods/.test(parse) &&
      /p\.debut_date = /.test(parse) &&
      /p\.zodiac = zodiac_of/.test(parse) &&
      /note: label_of\(&raw\)/.test(parse) &&
      !/趣味/.test(parse),
  ],
  [
    "แถวขยะที่เว็บใส่ชื่อเรื่องเป็นชื่ออื่น ไม่มีตัวอ่าน ยาวเกิน 12 ตัว ตัดทิ้ง",
    /kana\.is_empty\(\) && r\.is_empty\(\) && k\.chars\(\)\.count\(\) > 12/.test(parse),
  ],
  [
    "หน้าต่างตรวจกับแผงแสดงชื่อเล่น ราศี ช่วงที่เล่นทุกช่วง วันเดบิวต์",
    /nick: "ชื่อเล่น"/.test(rev) &&
      /zodiac: "ราศี"/.test(rev) &&
      /periodLabel\(periodsOf\(p\)\)/.test(rev) &&
      /\["ชื่อเล่น"/.test(prof) &&
      /periodLabel\(periodsOf\(prof\)\)/.test(prof) &&
      /prof\.debutDate/.test(prof),
  ],
  [
    "ชื่ออื่นทุกชื่อตั้งเป็นชื่อหลักได้ มีไอคอน ย้ายประวัติกับรูปตาม (ข้อ 584.188)",
    /<JavMainNames name=\{p\.name\} prof=\{prof\}( javMap=\{[^}]+\})? \/>/.test(prof) &&
      /<IbSwap size=\{12\} \/>\{busy === it\.main \? "กำลังตั้ง" : "ตั้งเป็นชื่อหลัก"\}/.test(main) &&
      /javApi\.actressSetMain/.test(main) &&
      /move_profile\(m, &old, &new\)/.test(rn) &&
      (lib.match(/actress_rename::jav_actress_set_main/g) ?? []).length === 1,
  ],
  ["ปิดตอนยังไม่บันทึกถามก่อน", /data-jav-prof-saveclose/.test(ui) && /data-jav-prof-discard/.test(ui)],
  ["เว้นจังหวะคนละราว 6 วินาที ไม่ยิงถี่", /await sleep\(4500\)/.test(pf) && /await sleep\(1500\)/.test(pf)],
  ["ติดด่าน Cloudflare หยุดทั้งชุด ให้ผ่านด่านแล้วดึงต่อ", /Cloudflare\|ไม่ใช่หน้า minnano/.test(ui) && /break;/.test(ui)],
  [
    "หน้าผลค้นหา ชื่อตรงคนเดียวพาไปหน้านั้น หลายคนส่งรายชื่อ ไม่เลือกให้",
    /const exact = cands\.filter\(\(c\) => clean\(c\.name\) === clean\(want\)\);/.test(rs) &&
      /\.replace\(\/\[\\s\u3000・\]\+\/g, ''\)/.test(rs) &&
      /exact\.length === 1 \? exact\[0\]\.url/.test(rs) &&
      /"many"/.test(rs),
  ],
  [
    "911.1 เจอหลายคนมีปุ่มดึงทีละคน ไปหน้าของคนที่เลือกเลย ดึงใหม่ได้คนเดิม",
    /data-jav-prof-cand\b/.test(ui) &&
      /if \(url\) await browserApi\.go\(url\);/.test(pf) &&
      /void run\(i, r\.chosen\);/.test(ui),
  ],
  [
    "คำสั่งลงทะเบียนทั้งสองที่ และฝั่งหน้าจอเรียกได้",
    (lib.match(/actress_profile_bulk::jav_actress_profile_step/g) ?? []).length === 1 &&
      /actressProfileStep:/.test(api),
  ],
  [
    "av-wiki ต่อท้ายรหัสค่ายทั่วไปกับหนังสมัครเล่นของ MGStage (ชนิด mgs)",
    /"mgs" => vec!\["av-wiki"\]/.test(more) &&
      /"standard" if has_cids => vec!\["Jav321", "DLgetchu", "av-wiki"\]/.test(more) &&
      /"standard" => vec!\["DLgetchu", "av-wiki"\]/.test(more),
  ],
  [
    "av-wiki อยู่ในรายชื่อเว็บทั้ง Rust หน้าตั้งค่า และตัวทดสอบเว็บรายวัน",
    /"DLgetchu",\s*"av-wiki",?\s*\];/.test(merge) &&
      /"DLgetchu",\s*"av-wiki",?\s*\];/.test(sites) &&
      /\("av-wiki",\s*"200GANA-2814"\)/.test(health),
  ],
  [
    "ตัวอ่านภาษาอังกฤษคู่คานะทั้งหน้าต่างดึงหลายคนและตรวจทีละคน (ข้อ 584.190)",
    /ตัวอ่าน \{pf\.kana\} \(\{englishReading\(pf\.kana, r\.name, pf\.roman\)\}\)/.test(ui) &&
      /\(\{englishReading\(got\.kana, who, got\.roman\)\}\)/.test(rev),
  ],
  [
    "ไม่มั่นใจ มีปุ่มสลับนามสกุลกดเอง มีไอคอน กดซ้ำยกเลิก บันทึกแล้วเรียงทั้งคลัง (ข้อ 584.190)",
    /const unsure = !!r\.verdict && !SURE\.includes\(r\.verdict\)/.test(ui) &&
      /<IbSwap size=\{12\} \/>\{r\.order \? "ไม่สลับ" : "สลับนามสกุล"\}/.test(ui) &&
      /const key = r\.order\?\.trim\(\) \|\| r\.name;/.test(ui) &&
      /data-profile-flip/.test(rev) &&
      /flipOn \? flipped : who/.test(rev),
  ],
  [
    "เลือกรายคนก่อนดึง ตั้งต้นติ๊กทุกคน หัวตารางเลือกทั้งหมด คนที่ไม่ติ๊กข้าม ไม่ติ๊กเลยปุ่มกดไม่ได้บอกเหตุผล (ข้อ 584.194)",
    /state: "wait", go: true, pick: false/.test(ui) &&
      /: canFetch\(x\) && x\.go\);/.test(ui) &&
      /if \(!take\(r, i\)\) continue;/.test(ui) &&
      /data-jav-prof-goall/.test(ui) &&
      /data-jav-prof-go \/>/.test(ui) &&
      /aria-disabled=\{!p\.goCount \|\| undefined\} title=\{p\.goCount \? undefined : "ยังไม่ได้ติ๊กคนที่จะดึง"\}/.test(ui),
  ],
  [
    "ดึงครบแล้วปิดหน้าต่างเว็บเอง ติดด่านหรือกดหยุดไม่ปิด (ข้อ 584.195)",
    /blocked = true;\s*break;/.test(ui) && /if \(!blocked && !stop\.current\) void javApi\.webClose\(\)/.test(ui),
  ],
  [
    "ปุ่มล่าง ปิดซ้ายสุด ขวาเรียงเริ่มดึงแล้วบันทึก ปุ่มหลักขวาสุด (ข้อ 584.196)",
    ui.indexOf("data-jav-prof-close") < ui.indexOf("data-jav-prof-run") &&
      ui.indexOf("data-jav-prof-run") < ui.indexOf("data-jav-prof-save") &&
      /<span style=\{\{ display: "flex", gap: 8 \}\}>/.test(ui),
  ],
  [
    "ทุกแถวมีรูปนักแสดงที่เลือกใช้ ไม่มีรูปขึ้นตัวแรกของชื่อ (ข้อ 584.197)",
    /photo=\{thumbUrl\(getActressPhoto\(settings\?\.javActressPhotos, r\.name\) \?\? null\)\}/.test(ui) &&
      /<td className="jpb-photo">\{p\.photo \? \(<img/.test(ui),
  ],
  [
    "กดทั้งแถวก็ติ๊กได้ ยังไม่ดึงสลับช่องดึง ดึงแล้วสลับช่องบันทึก กดปุ่มในแถวไม่ติ๊ก (ข้อ 584.198)",
    /closest\("button, input, a"\)\) return; if \(pf\) p\.onPick\(!r\.pick\); else if \(canFetch\(r\)\) p\.onGo\(!r\.go\);/.test(
      ui,
    ),
  ],
  [
    "ช่องผล ป้ายผลกับป้ายผลตรวจชื่อทรงเดียวกัน ซ้อนกันชิดซ้าย (ข้อ 584.199)",
    /<div className="jpb-result">/.test(ui) &&
      /className=\{"sh-chip jpb-verdict "/.test(ui) &&
      /\.jpb-result \{ display: flex; flex-direction: column; align-items: flex-start;/.test(css),
  ],
  [
    "ปุ่มดูทั้งหมด มีไอคอน เปิดหน้าต่างตรวจตัวเดียวกับดึงคนเดียวแบบดูอย่างเดียว ไม่มีหน้าต่างอ่านอย่างเดียวแยก (ข้อ 584.234 584.234.1)",
    /<IbEye size=\{12\} \/>ดูทั้งหมด/.test(ui) &&
      /openProfileReview\(r\.name, r\.profile, true, \{ keys: r\.keys, photo: r\.photo \}, \(x\) => set\(i, \{ keys: x\.keys as Key\[\], photo: x\.photo \}\)\)/.test(
        ui,
      ) &&
      (ui.match(/data-jav-prof-detail>/g) ?? []).length === 1 &&
      !/JavProfileDetail/.test(ui) &&
      !existsSync("src/pages/shelf/JavProfileDetail.tsx"),
  ],
  [
    "หน้าต่างตรวจแบบดูอย่างเดียวเหลือปุ่มปิดปุ่มเดียว ไม่มีปุ่มบันทึกกับไม่บันทึก และวางหลังเนื้อหาหน้าใน App ขึ้นทับหน้าต่างดึงรวม (ข้อ 584.234 584.234.1)",
    /actions=\{ ?view \? \(<button type="button" className="btn btn-ghost" onClick=\{\(\) => setGot\(null\)\} data-profile-close><IcClose size=\{12\} \/>ปิด<\/button>\) : \(\s*<>/.test(
      rev,
    ) &&
      /void open\(d\?\.name, d\?\.profile, !!d\?\.view, d\?\.pick, d\?\.onPick\)/.test(rev) &&
      rd("src/App.tsx").indexOf("<JavProfileReview />") > rd("src/App.tsx").indexOf("</main>"),
  ],
  [
    "ติ๊กช่องในหน้าต่างดูทั้งหมดแล้วมีผลตอนบันทึก บันทึกเฉพาะช่องที่ติ๊ก ไม่ติ๊กรูปไม่เก็บรูป แถวบอกจำนวนช่อง (ข้อ 584.234.2)",
    /if \(got && view\) onPick\.current\?\.\(\{ keys: \[\.\.\.on\], photo: photoOn \}\);\s*\}, \[on, photoOn, got, view\]\)/.test(
      rev,
    ) &&
      /mergePicked\(saved\[key\], r\.profile, new Set\(r\.keys\)\)/.test(ui) &&
      /r\.profile\.photo && r\.photo !== false/.test(ui) &&
      /data-jav-prof-keys>บันทึก \{r\.keys\.length\} ช่อง/.test(ui) &&
      /EMPTY: Partial<Row> = \{ keys: undefined, photo: undefined/.test(ui) &&
      /\{ \.\.\.EMPTY, \.\.\.keep, state: "run" \}/.test(ui),
  ],
  [
    "แผงประวัติมีปุ่มลบข้อมูลข้างดึงใหม่ มีไอคอน ถามก่อนลบ ปุ่มลบสีแดงอยู่ซ้าย ลบเฉพาะประวัติ รูปไม่แตะ (ข้อ 584.235)",
    /<IbTrash size=\{13\} \/>ลบข้อมูล/.test(one) &&
      /\{prof && \(\s*<button[\s\S]{0,400}?data-jav-act-prof-del>/.test(one) &&
      /<Dialog open=\{askDel\}[\s\S]{0,160}?splitActions/.test(one) &&
      /className="btn btn-danger btn-sm" onClick=\{\(\) => \{ setAskDel\(false\); void removeProf\(\); \}\}/.test(
        one,
      ) &&
      /javApi\.actressProfileRemove\(name\)/.test(one) &&
      /remove_profile\(m, &name\)/.test(rn) &&
      !/to_trash|remove_file|move_photos_in\(&dir, &photo_key\(&name/.test(
        rn.slice(rn.indexOf("fn jav_actress_profile_remove")),
      ) &&
      (lib.match(/actress_rename::jav_actress_profile_remove/g) ?? []).length === 1 &&
      /actressProfileRemove: \(name: string\) => call<boolean>\("jav_actress_profile_remove"/.test(api),
  ],
  [
    "ตัวกรองทุกช่องบนหน้านักแสดงมีจำนวนคนต่อท้ายตัวเลือก ตัวเลือกทั้งหมดบอกจำนวนรวม คัพเลือกทีละตัว ส่วนสูงมี 165 ถึง 169 กับ 170 ขึ้นไป (ข้อ 584.236 584.236.1 584.236.2)",
    ["age", "height", "cup", "bust", "waist", "hip"].every((k) => bar.includes(`options={prof("${k}", `)) &&
      /note: cnt\(photoOk\[v\]\)/.test(bar) &&
      /ERA_OPTIONS\.map\(\(o\) => ?\(?o\.value \? \{ \.\.\.o, note: cnt\(\(x\) => matchEra/.test(bar) &&
      /note: cnt\(\(x\) => matchZodiac\(x\.prof, o\.value\)\)/.test(bar) &&
      /label: `ราศีทั้งหมด \(\$\{total\}\)`/.test(bar) &&
      /cups\.map\(\(c\) => \(\{ value: c, label: `คัพ \$\{c\}` \}\)\)/.test(bar) &&
      !/คัพ A ถึง B/.test(bar) &&
      /value: "170-" as const, label: "170 ซม\. ขึ้นไป"/.test(bar),
  ],
  [
    "หน้าต่างดึงรวมสูงคงที่ คนเดียวก็ใหญ่เท่าตอนหลายคน (ข้อ 584.237)",
    /title=\{`ดึงประวัตินักแสดง \$\{rows\.length\} คน`\} width=\{860\} height="min\(720px, 88vh\)"/.test(ui),
  ],
  [
    "Gemini รอบสอง (ข้อ 584.239) ป้ายเว็บของรูป libredmm.com ไม่ใช่ DMM · ค่าตั้งยังโหลดไม่เสร็จไม่เขียนรูปกับคนที่ชอบทับ",
    /\/\(\^\|\\\.\)dmm\\\.\(co\\\.jp\|com\)\$\//.test(rd("src/lib/actressPhotos.ts")) &&
      ["Review", "Bulk"].every((f) => {
        const s = rd(`src/pages/shelf/JavProfile${f}.tsx`);
        const at = s.indexOf("const save = async");
        return (
          at > 0 &&
          /^const save = async \(\) => \{\s*(\/\/[^\n]*\s*)*if \(!settings\) \{[\s\S]{0,260}?return;/.test(s.slice(at))
        );
      }),
  ],
  [
    "Gemini ชุดแรก (ข้อ 588.2) ทดสอบเว็บได้ 0 ช่องขึ้นอ่านข้อมูลไม่ได้ มีสีและคำอธิบายในหน้าตั้งค่า · ทดสอบเว็บไม่หาปกความละเอียดสูง · ปิดหน้าต่างเว็บระหว่างลากกรอบหน้าจอเลิกรอ · ตัวอ่านหน้าต่างเว็บชื่อขีดเสียงยาวเป็นอักษรโรมัน",
    /ok_status\(fields\)/.test(health) &&
      /broken: "อ่านข้อมูลไม่ได้"/.test(rd("src/lib/siteHealth.ts")) &&
      /\["ok", "broken", "notfound"/.test(rd("src/pages/settings/SetSiteHealth.tsx")) &&
      /\.sh-broken \{/.test(css) &&
      /\.sh-dot\.sh-broken \{/.test(css) &&
      /hires && !quick && !probe && !prio\.contains_key\("cover"\)/.test(rd("src-tauri/src/app/javmeta/fetch.rs")) &&
      /if !browser::is_open\(&app\) \{\s*return Ok\(Some\(RegionPick \{\s*cancel: true/.test(
        rd("src-tauri/src/app/javmeta/webview.rs"),
      ) &&
      /let is_ascii = super::names_split::fold_macrons\(&name\)\.is_ascii\(\);/.test(
        rd("src-tauri/src/app/javmeta/webview.rs"),
      ),
  ],
  [
    "Gemini ชุดแรก (ข้อ 592) กุญแจกับคำค้นของ FANZA API เข้ารหัสก่อนใส่ลิงก์",
    [
      "url_part(self.fanza_key.0.trim())",
      "url_part(self.fanza_key.1.trim())",
      "url_part(word.trim())",
      "api_id={ai}&affiliate_id={af}",
    ].every((k) => rd("src-tauri/src/app/javmeta/fetch_sources.rs").includes(k)),
  ],
  [
    "ระหว่างดึง ส่งชื่อกับลำดับไปแถวสแกนของหน้าต่างเว็บ จบแล้วส่ง null (ข้อ 584.201)",
    /scan\(\{ name, \.\.\.at, step: "open" \}\)/.test(pf) &&
      /scan\(\{ name, \.\.\.at, step: "read" \}\)/.test(pf) &&
      /scan\(null\);/.test(ui) &&
      /sendScan\(null\);/.test(one) &&
      /if \(scan\) return <ScanRow s=\{scan\} \/>;/.test(tools) &&
      /@keyframes bbar-scan/.test(bcss) &&
      /prefers-reduced-motion/.test(bcss),
  ],
  ["ป้ายกำลังอ่านในแถวมีแสงกวาด (ข้อ 584.201)", /run: "sh-run"/.test(ui) && /\.sh-chip\.sh-run::after/.test(css)],
  [
    "ปุ่มดึงใหม่เฉพาะคนนั้นกับลบข้อมูลที่อ่านได้ มีไอคอน กำลังดึงกดไม่ได้บอกเหตุผล (ข้อ 584.204)",
    /<IcRefresh size=\{12\} \/>ดึงใหม่/.test(ui) &&
      /<IbTrash size=\{12\} \/>ลบข้อมูล/.test(ui) &&
      /onRefetch=\{\(\) => \{\s*if \(!running\) void run\(i, r\.chosen\);\s*\}\}/.test(ui) &&
      /"กำลังดึงคนอื่นอยู่ รอให้เสร็จก่อน"/.test(ui),
  ],
  [
    "ชั้นสแกนบนหน้าเว็บก่อนอ่าน ถอดหลังอ่าน (ข้อ 584.205)",
    /javApi\.webScanFx\(true, `กำลังอ่านประวัติ \$\{name\}`\)/.test(pf) &&
      /javApi\.webScanFx\(false\)/.test(pf) &&
      (lib.match(/actress_profile_bulk::jav_web_scan_fx/g) ?? []).length === 1,
  ],
  [
    "ตารางคอลัมน์ตายตัว ก่อนหลังดึงไม่เลื่อน (ข้อ 584.206)",
    /<colgroup><col className="jpb-c-check" \/>/.test(ui) &&
      /\.javprof-bulk \{ table-layout: fixed; width: 100%; \}/.test(css),
  ],
  ["สัดส่วนเขียนคำว่าคัพ (ข้อ 584.207)", /` คัพ \$\{pf\.cup\}`/.test(ui)],
  [
    "ถามก่อนปิด ซ้ายไม่บันทึก ขวากลับไปเลือกต่อแล้วบันทึกแล้วปิด บอกชื่อคนที่ติ๊ก (ข้อ 584.211)",
    ui.indexOf("data-jav-prof-discard") < ui.indexOf("data-jav-prof-back") &&
      ui.indexOf("data-jav-prof-back") < ui.indexOf("data-jav-prof-saveclose") &&
      /<IbBack size=\{13\} \/>กลับไปเลือกต่อ/.test(ui) &&
      /picked\.map\(\(r\) => \(<span key=\{r\.name\} className="jpb-askname">/.test(ui),
  ],
  [
    "ดึงรวมกับดึงคนเดียวใช้ขั้นตอนตัวกลางเดียวกัน (ข้อ 584.210)",
    /const s = await readProfile\(r\.want, r\.name, at, scan, url, r\.old\);/.test(ui) &&
      /await readProfile\(want, name, \{ i: 1, n: 1 \}, sendScan, undefined, old\)/.test(one) &&
      /want = namesOf\(p\.name, p\.javMap\)\[0\] \?\? p\.name;/.test(one) &&
      /javApi\.webScanFx\(true/.test(pf) &&
      /s\.kind === "hop"/.test(pf) &&
      !/javApi\.webScanFx\(true/.test(ui),
  ],
  [
    "ดึงคนเดียวไม่เปิดหน้าต่างรวม ขึ้นหน้าต่างตรวจทีละคนพร้อมประวัติที่อ่านแล้ว ปุ่มบอกกำลังดึง (ข้อ 584.210.2)",
    /openProfileReview\(name, s\.profile\)/.test(one) &&
      !/BulkDialog/.test(one) &&
      /\{busy \? "กำลังดึง" : prof \? "ดึงใหม่" : "ดึงประวัติ"\}/.test(one) &&
      /given \?\? \(await javApi\.actressProfileRead\(\)\)/.test(rev),
  ],
  [
    "บันทึกแล้วเก็บรูปจาก minnano-av คนที่ยังไม่มีรูปหลักตั้งให้ ค่าตั้งสะสมทีละคนบันทึกครั้งเดียว (ข้อ 584.212)",
    /javApi\.actressPhotoFetch\(key, \[r\.profile\.photo\]\)/.test(ui) &&
      /!getActressPhoto\(cur\.photos, key\)/.test(ui) &&
      (ui.match(/await update\(/g) ?? []).length === 1 &&
      /await update\(\{ javActressPhotos: cur\.photos, javFavActresses: cur\.favs \}\)/.test(ui),
  ],
  [
    "หน้าต่างตรวจทีละคนมีแถวรูปโปรไฟล์ช่องติ๊ก นับรวมในปุ่มบันทึก เก็บรูปเฉพาะที่ติ๊ก ค่าตั้งบันทึกครั้งเดียว (ข้อ 584.213)",
    /\{got\.photo && <JavProfilePhotoRow url=\{got\.photo\} on=\{photoOn\}/.test(rev) &&
      /if \(photoOn && got\.photo\)/.test(rev) &&
      /บันทึก \(\{picks\} ช่อง\)/.test(rev) &&
      (rev.match(/await update\(/g) ?? []).length === 1 &&
      /javApi ?\.latestThumb\(p\.url, keyOf\(p\.url\)\)/.test(flat(rd("src/pages/shelf/JavProfilePhotoRow.tsx"))),
  ],
  [
    "หัวประวัติในแผงเขียนแค่ประวัติ (ชื่ออยู่แถวตัวอ่าน) แถวประวัติอยู่ในกรอบ (ข้อ 584.215 584.226)",
    /<span>ประวัติ<\/span>/.test(one) &&
      !/prof\?\.roman \? ` \(/.test(one) &&
      /<div className="javact-prof-box" data-jav-act-prof-box>/.test(one) &&
      /\.javact-prof-box \{ border: 1px solid/.test(css),
  ],
  [
    "ป้ายผลตรวจชื่อต่อท้ายตัวอ่าน เขียวมีเครื่องหมายถูก ส้มเมื่อต้องดู (ข้อ 584.225)",
    /judgeName\(name, prof\.kana, prof\.roman, aliasRomans\(prof\)\)/.test(one) &&
      /k === "ตัวอ่าน" && verdict && <NameMark v=\{verdict\} \/>/.test(one) &&
      /\{sure && <IbTick size=\{11\} \/>\}/.test(one),
  ],
  [
    "ชี้ป้ายเว็บบอกว่ารูปมาจากเว็บไหน ลายนิ้วมือแบบเดียวกับ Rust (ข้อ 584.223)",
    /siteOfPhoto\(path, knownUrls\)/.test(rd("src/pages/shelf/JavActressPhotos.tsx")) &&
      /0xcbf29ce484222325n/.test(rd("src/lib/actressPhotos.ts")) &&
      /0x100000001b3n/.test(rd("src/lib/actressPhotos.ts")),
  ],
  [
    "รูปโปรไฟล์ใช้ตัวรูปขยายเดิม HoverBig ปุ่มมุมสีจากรูป กดรูปขยาย (ข้อ 584.216 584.216.2)",
    /<HoverBig src=\{src\} noPop clickOpen/.test(flat(rd("src/pages/shelf/JavProfilePhotoRow.tsx"))) &&
      !/ImageViewer/.test(flat(rd("src/pages/shelf/JavProfilePhotoRow.tsx"))),
  ],
  [
    "ไม่มีกล่องสีตายตัวทับรูปโปรไฟล์ ไม่มีปุ่มดูรูปใหญ่ที่เพิ่มเอง (ข้อ 584.216.1 584.216.2)",
    !/jprof-photo-zoom/.test(flat(rd("src/pages/shelf/JavProfilePhotoRow.tsx"))) &&
      !/jprof-photo-zoom/.test(css) &&
      !/ดูรูปใหญ่/.test(flat(rd("src/pages/shelf/JavProfilePhotoRow.tsx"))),
  ],
  [
    "ปุ่มเก็บรูปจาก minnano-av ขึ้นเฉพาะตอนยังไม่ได้เก็บ (ข้อ 584.217)",
    /\{prof\.photo && photoTodo && \(/.test(one) && /javApi \.actressPhotoPending\(name, \[url\]\)/.test(one),
  ],
  [
    "รูปใหญ่ในแผงนักแสดง มีรูปแล้วกดขยายเต็มจอ ไม่เปิดหน้าต่างเลือกไฟล์ ไม่มีรูปกดกรอบว่างเลือกรูป รูปเล็กไม่มีปุ่มขยาย (ข้อ 584.218 584.219)",
    /onPick=\{\(\) => void pickPhoto\(\)\}/.test(rd("src/pages/shelf/JavActressDetail.tsx")) &&
      /onClick=\{url \? undefined : onPick\}/.test(rd("src/pages/shelf/JavActressBig.tsx")) &&
      /<HoverBig src=\{url\} noPop clickOpen/.test(rd("src/pages/shelf/JavActressBig.tsx")) &&
      !/HoverBig/.test(rd("src/pages/shelf/JavActressPhotos.tsx")),
  ],
  [
    "ปุ่มรูปทั้งสี่แถวเดียวใต้รูปใหญ่ ใส่รูปเอง ครอปจากปก ดึงรูปจากเว็บ เลิกใช้รูป หัวรูปทั้งหมดบรรทัดของตัวเอง (ข้อ 584.220)",
    (() => {
      const ph = rd("src/pages/shelf/JavActressPhotos.tsx"),
        d = rd("src/pages/shelf/JavActressDetail.tsx");
      const row = ph.slice(ph.indexOf("data-jav-act-photo-tools"), ph.indexOf('className="javact-photos-h"'));
      return (
        /\{p\.tools\}/.test(row) &&
        /data-jav-act-fetch/.test(row) &&
        /data-jav-act-unuse/.test(row) &&
        /tools=\{\s*<>[\s\S]*ใส่รูปเอง[\s\S]*ครอปจากปก[\s\S]*<\/>\s*\}\s*\/>/.test(d) &&
        !/data-jav-act-photo-tools/.test(d)
      );
    })(),
  ],
  [
    "ค่ายในแผงนักแสดงเป็นป้ายสีฟ้าขอบมนแบบแผงหนัง กดกรองได้ (ข้อ 584.221 922)",
    /className="javchip studio"/.test(rd("src/pages/shelf/JavActressDetail.tsx")) &&
      !/` ค่าย \$\{studios\.join/.test(rd("src/pages/shelf/JavActressDetail.tsx")),
  ],
  [
    "แผงประวัติมีแถวตัวอ่านบนสุด ช่วงที่ยังเล่นแสดง now (ข้อ 584.222 584.224)",
    /\["ตัวอ่าน", prof\.kana \? `\$\{prof\.kana\} \(\$\{englishReading\(prof\.kana, name, prof\.roman\)\}\)`/.test(one) &&
      /\["ช่วงที่เล่น", periodLabel\(periodsOf\(prof\)\)\]/.test(one) &&
      /case "active": return periodLabel\(periodsOf\(p\)\);/.test(rev),
  ],
  ["ข้อความบนจอของหน้าต่างไม่มีเครื่องหมาย ·", !/>[^<{;]*·[^<]*</.test(ui) && !/>[^<{]*·[^<]*</.test(main)],
];
let bad = 0;
for (const [name, ok] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}`);
}
console.log(`\nผ่าน ${checks.length - bad} จาก ${checks.length}`);
process.exit(bad ? 1 : 0);
