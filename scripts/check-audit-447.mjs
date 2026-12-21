// แก้บั๊กสีส้มสองข้อสุดท้ายของรายงาน AUDIT-2026-12-12 (BUGS ข้อ 447 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์สอย่างเดียว ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมจริงตรวจด้วยเทส Rust
//   ข้อ 13 ตั้งชื่อตามรหัส ป้ายฉบับกับเลขแผ่นไม่หาย (เทส Rust javmeta/tests.rs rename_keeps_edition_and_disc)
//   ข้อ 24 ฝังฟอนต์ตัวหนาตัวเอียงที่ซับใช้ (เทส Rust subtitle/fonts_tests.rs reads_bold_italic_wants_from_styles_and_tags finds_bold_file_beside_regular)
// node scripts/check-audit-447.mjs
import { readFileSync } from "fs";

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};

const rn = rd("src-tauri/src/app/javmeta/rename.rs") + rd("src-tauri/src/app/javmeta/rename/names.rs"); // แยกไฟล์ตอน BUGS ข้อ 708.1
const prev = slice(rn, "pub fn jav_rename_preview", "\n}\n");
check(
  "ข้อ 13 ตัวอย่างชื่อใหม่แยกป้ายฉบับกับเลขแผ่นจากชื่อเดิม",
  prev.includes("let (pat, tail) = split_tail(&pattern, &old_name, real);"),
  null,
);
check(
  "ข้อ 13 ป้ายต่อท้ายหลังตัดความยาว ไม่โดนตัดทิ้ง",
  prev.includes("longest + tail_n") && prev.includes("new_stem.push_str(&tail);"),
  null,
);
const ep = slice(rn, "pub fn edition_parts", "\n}\n");
check(
  "ข้อ 13 ป้าย -UC -U -C -leak -4K และเลขแผ่น -cd",
  ['"-UC"', '"-U"', '"-C"', '"-leak"', "res_tag(w, h)", '"-cd{d}"'].every((x) => ep.includes(x)) &&
    slice(rn, "pub fn res_tag", "\n}\n").includes("4K"),
  ep.slice(0, 300),
);
check(
  "ข้อ 13 แพตเทิร์นมี {edition} {part} วางตำแหน่งเองได้ ไม่ต่อท้ายซ้ำ",
  slice(rn, "pub fn split_tail", "\n}\n").includes('if !pattern.contains("{part}")'),
  null,
);
check(
  "ข้อ 13 หน้าต่างเปลี่ยนชื่อบอกว่าป้ายจากชื่อเดิมต่อท้ายให้เอง",
  rd("src/pages/shelf/JavRenameDialog.tsx").includes("data-jav-rename-tail"),
  null,
);

const ft = rd("src-tauri/src/subtitle/fonts.rs");
check(
  "ข้อ 24 อ่านน้ำหนักกับบิตเอียงจากตาราง OS/2",
  ft.includes('b"OS/2"') && ft.includes("weight = u16be(&os2, 4)") && ft.includes("italic = u16be(&os2, 62) & 1 == 1"),
  null,
);
const fi = slice(ft, "fn find_in<'a>", "\n}\n");
check(
  "ข้อ 24 หาไฟล์ตามความเอียงก่อน แล้วน้ำหนักใกล้ที่สุด",
  fi.includes("i32::from(f.italic != italic) * 1000") && fi.includes("min_by_key"),
  fi,
);
check(
  "ข้อ 24 อ่านแบบที่ซับใช้จากช่อง Bold Italic ของสไตล์และคำสั่ง \\b \\i",
  ft.includes("pub fn ass_font_wants") && ft.includes('at("bold", 7)') && ft.includes("strip_prefix('i')"),
  null,
);
const ins = rd("src-tauri/src/merge/inspect.rs");
check(
  "ข้อ 24 หน้ารวมไฟล์ใช้แบบที่ซับใช้ทั้งตอนเพิ่มซับและตอนเช็กฟอนต์ที่หนังยังไม่มี",
  (ins.match(/find_styled\(/g) ?? []).length === 2 && (ins.match(/ass_font_wants\(/g) ?? []).length === 2,
  (ins.match(/find_styled\(/g) ?? []).length,
);
check("ข้อ 24 หนังมีแค่ตัวปกติ ตัวหนาที่ซับใช้ยังนับว่าขาด", ins.includes("!have.iter().any(|f| w.matches(f))"), null);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
