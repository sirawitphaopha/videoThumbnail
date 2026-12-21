// นับคำเตือน clippy รายไฟล์รายกฎ เทียบฐาน (BUGS ข้อ 196.3 853) ใช้ใน scripts/check-clippy.mjs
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
    else if (rule === "clippy::needless_pass_by_value" && inCommandHead(read(file), hit.line)) skipped++;
    else warnings.push(hit);
  }
  return { errors, warnings, skipped };
}

export function perFile(warnings) {
  const out = {};
  for (const w of warnings) (out[w.file] ??= {})[w.rule] = (out[w.file][w.rule] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** ไฟล์ที่คำเตือนกฎไหนเกินฐาน ไฟล์ใหม่ฐานเป็นศูนย์ */
export const above = (now, base) =>
  Object.entries(now).flatMap(([f, rules]) =>
    Object.entries(rules)
      .filter(([r, n]) => n > (base[f]?.[r] ?? 0))
      .map(([r, n]) => `${f} ${r.replace("clippy::", "")} ${base[f]?.[r] ?? 0} → ${n}`),
  );
