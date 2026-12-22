/* อ่านรายการข้อมูลที่เว็บส่งมา หาลิงก์กับรูปในนั้น (BUGS ข้อ 999.1 999.2) */

export const isEmpty = (v: unknown): boolean =>
  v === null || v === "" || v === undefined || (typeof v === "object" && Object.values(v).every(isEmpty));

export const isLink = (v: unknown): v is string => typeof v === "string" && /^https?:\/\/\S+$/i.test(v);
/** ลิงก์ที่ชี้ไปไฟล์รูป ดูจากนามสกุลก่อนเครื่องหมายคำถาม */
export const isImage = (v: unknown): v is string =>
  isLink(v) && /\.(jpe?g|png|gif|webp|bmp)$/i.test(v.split(/[?#]/)[0] ?? "");

/** รูปทุกรูปในรายการ เรียงตามที่แสดง ไม่ซ้ำ */
export function imageLinks(v: unknown): string[] {
  const out = new Set<string>();
  const walk = (x: unknown) => {
    if (isImage(x)) out.add(x);
    else if (typeof x === "object" && x !== null) Object.values((Array.isArray(x) && byKey(x)) || x).forEach(walk);
  };
  walk(v);
  return [...out];
}

/** รายการที่ทุกชิ้นมีแต่ลิงก์รูป (r18.dev ส่งรูปใหญ่คู่รูปเล็กมาทีละภาพ) จัดใหม่เป็นชุดละชื่อช่อง · ไม่เข้าแบบนี้ได้ null */
export function byKey(list: unknown[]): Record<string, string[]> | null {
  const out: Record<string, string[]> = {};
  for (const x of list) {
    if (typeof x !== "object" || x === null || Array.isArray(x)) return null;
    for (const [k, u] of Object.entries(x)) {
      if (isEmpty(u)) continue;
      if (!isImage(u)) return null;
      (out[k] ??= []).push(u);
    }
  }
  return Object.keys(out).length ? out : null;
}
