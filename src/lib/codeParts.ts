/* หารหัสหนังในข้อความ ใช้กับข้อความที่มีรหัสปนกับคำอื่น เช่นแถบแจ้งผล (BUGS ข้อ 866) */

/** ตัวเลขสามหลักขึ้นไป คำอย่าง UTF-16 กับ AC-3 จึงไม่ติดมา · ISO-8859 เป็นชื่อรหัสตัวอักษร */
const CODE = /(?<![A-Za-z0-9])(?!ISO-)(?:FC2-PPV-\d{5,8}|\d{0,3}[A-Z]{2,6}-\d{3,5})(?![A-Za-z0-9])/g;

/** แบ่งข้อความเป็นท่อน code บอกว่าท่อนนั้นเป็นรหัสหนัง */
export function codeParts(text: string): { text: string; code: boolean }[] {
  const out: { text: string; code: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(CODE)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), code: false });
    out.push({ text: m[0], code: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), code: false });
  return out;
}
