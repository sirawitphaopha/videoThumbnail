/* หาก้อนที่พับได้ในโค้ด ดูจากการเยื้อง แบบเดียวกับที่ VS Code ใช้กับภาษาที่ไม่มีตัวอ่านเฉพาะ (มอค BUGS ข้อ 1214.9) */

/** บรรทัดแรกของก้อน → บรรทัดสุดท้าย เลขบรรทัดเริ่มจาก 0 */
export type Folds = Map<number, number>;
const CLOSER = /^([})\]]|<\/|\/>)/,
  OPENS_AGAIN = /[{([]$/;

export function foldsOf(text: string): Folds {
  const lines = text.split("\n"),
    deep = lines.map((l) => (l.trim() ? l.length - l.trimStart().length : -1));
  const out: Folds = new Map();
  for (let i = 0; i < lines.length; i++) {
    if (deep[i] < 0) continue;
    let end = i,
      j = i + 1;
    for (; j < lines.length && (deep[j] < 0 || deep[j] > deep[i]); j++) if (deep[j] >= 0) end = j;
    if (end === i) continue;
    // บรรทัดปิดก้อนพับไปด้วยกัน ยกเว้นบรรทัดที่เปิดก้อนใหม่ต่อ เช่น } else {
    const last = lines[j]?.trim() ?? "";
    if (deep[j] === deep[i] && CLOSER.test(last) && !OPENS_AGAIN.test(last)) end = j;
    out.set(i, end);
  }
  return out;
}

/** ก้อนนอกสุด ก้อนที่อยู่ข้างในก้อนอื่นไม่นับ */
export function outer(folds: Folds): Set<number> {
  const out = new Set<number>();
  let past = -1;
  for (const [from, to] of folds) {
    if (from <= past) continue;
    out.add(from);
    past = to;
  }
  return out;
}
