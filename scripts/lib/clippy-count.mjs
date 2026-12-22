// อ่านคำเตือน clippy จากผลของ cargo (BUGS ข้อ 196.3 853 981) ใช้ใน scripts/check-clippy.mjs
const FN = /^\s*(pub(\([^)]*\))?\s+)?(const\s+)?(async\s+)?(unsafe\s+)?fn\s/;

/** บรรทัดนี้อยู่ในหัวของคำสั่งที่หน้าจอเรียกไหม · Tauri บังคับให้รับค่าเป็นเจ้าของ เขียนแบบยืมไม่ได้
 * ป้ายที่ rustfmt แตกเป็นหลายบรรทัด (#[allow(\n    clippy::…,\n    reason = …\n)]) ข้ามทั้งก้อน เดิมหยุดที่บรรทัดกลางป้าย นับคำสั่งเป็นฟังก์ชันธรรมดา (BUGS ข้อ 977.1) */
export function inCommandHead(lines, at) {
  let fn = at - 1;
  while (fn >= 0 && !FN.test(lines[fn])) fn--;
  let inAttr = false;
  for (let i = fn - 1; i >= 0; i--) {
    const l = lines[i].trim();
    if (inAttr) {
      if (l.startsWith("#[")) inAttr = false;
      continue;
    }
    if (l.startsWith("#[tauri::command")) return true;
    if (!l.startsWith("#") && l.endsWith(")]")) {
      inAttr = true;
      continue;
    }
    if (!l.startsWith("#") && !l.startsWith("//")) return false;
  }
  return false;
}

/** ชนิดที่ Tauri ส่งให้คำสั่งเอง รับแบบยืมไม่ได้ */
const GIVEN = /^(tauri::)?(AppHandle|State<)/;

/** รายการกับก้อนข้อมูลที่คำสั่งแค่อ่าน · Tauri สร้างขึ้นใหม่จาก JSON ไม่มีเจ้าของให้ยืม ไล่ดูทีละจุดแล้ว (BUGS ข้อ 982)
 * เขียนเป็น ชื่อคำสั่ง ชื่อค่า · ข้อความไม่อยู่ในนี้ ใช้ &str กับ Option<&str> */
const BUILT = new Set([
  "convert_expand exts",
  "convert_expand paths",
  "hash_compare hashes",
  "jav_actress_photo_pending urls",
  "jav_actress_profile_match profile",
  "ocr_inspect_draw cfg",
  "ocr_inspect_reload cfg",
  "ocr_inspect_teach cfg",
  "ocr_names lines",
  "ocr_remove_items idx",
  "subdoc_autosave doc",
  "subdoc_convert doc",
  "subdoc_render doc",
  "subdoc_temp doc",
  "vid_keys_save keys",
]);

/** จุดนี้เลี่ยงไม่ได้จริงไหม */
function mustOwn(lines, span) {
  if (!inCommandHead(lines, span.line_start)) return false;
  const { text, highlight_start: at } = span.text[0];
  if (GIVEN.test(text.slice(at - 1))) return true;
  let fn = span.line_start - 1;
  while (!FN.test(lines[fn])) fn--;
  const name = /\bfn (\w+)/.exec(lines[fn])[1],
    arg = /(\w+):\s*$/.exec(text.slice(0, at - 1))?.[1];
  return BUILT.has(`${name} ${arg}`);
}

/** ผลของ cargo --message-format=json → error กับคำเตือนที่ไม่ซ้ำ · read อ่านไฟล์เป็นรายบรรทัด */
export function parse(stdout, read) {
  const seen = new Set(),
    errors = [],
    warnings = [];
  let skipped = 0;
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.startsWith("{")) continue;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    const msg = m.message,
      sp = m.reason === "compiler-message" && msg.spans?.find((s) => s.is_primary);
    if (!sp) continue;
    const rule = msg.code?.code ?? "(ไม่มีชื่อกฎ)",
      file = sp.file_name.replaceAll("\\", "/");
    const key = `${msg.level}|${rule}|${file}|${sp.line_start}|${sp.column_start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const hit = { file, line: sp.line_start, rule, text: msg.message };
    if (msg.level === "error") errors.push(hit);
    else if (msg.level !== "warning") continue;
    else if (rule === "clippy::needless_pass_by_value" && mustOwn(read(file), sp)) skipped++;
    else warnings.push(hit);
  }
  return { errors, warnings, skipped };
}
