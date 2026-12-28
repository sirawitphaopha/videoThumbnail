/* สภาพไฟล์ 4 สี (สเปกข้อ 1 ตารางป้ายสี) · ใช้ที่เดียวทั้งชั้นวาง ตาราง เมนูซ้าย และหน้าตรวจไฟล์ */
import type { Movie } from "./api";

export type Kind = "ok" | "warn" | "bad" | "info";

/** ถึงเวลาเตือนตรวจซ้ำหรือยัง · 0 = ไม่ต้องเตือน */
export function reminderDue(m: Movie, days: number): boolean {
  if (!days || !m.check?.at) return false;
  return Date.now() / 1000 - m.check.at > days * 86400;
}

/** สีของเรื่องหนึ่ง · แดงเสียหายมาก่อน · ไม่ใช่ MKV เป็นฟ้า · ยังไม่เคยตรวจ ไฟล์เปลี่ยน ถึงเวลาตรวจซ้ำ เป็นเหลือง */
export function kindOf(m: Movie, reminderDays: number): Kind {
  // อ่านข้อมูลไฟล์ไม่ได้ เช่น ไฟล์ว่างหรือโหลดมาไม่ครบ นับเป็นเสีย เดิมขึ้นจุดฟ้าเหมือนไฟล์ปกติ (BUGS ข้อ 706)
  if (m.status === "bad" || (m.error && !m.missing)) return "bad";
  if (m.ext !== "mkv") return "info";
  // partial ตรวจแบบเร็วบอกไม่ได้ว่าไฟล์ครบ เป็นเหลืองชวนตรวจละเอียด (AUDIT ข้อ 28)
  if (m.status === "unchecked" || m.status === "changed" || m.status === "partial" || reminderDue(m, reminderDays))
    return "warn";
  return "ok";
}

/** คำบนชั้นวาง (ป้ายอธิบายสี) */
export const SHELF_LABEL: Record<Kind, string> = {
  ok: "ไฟล์สมบูรณ์",
  warn: "ควรตรวจ (ยังไม่เคยตรวจ ไฟล์เปลี่ยนไป หรือถึงเวลาตรวจซ้ำ)",
  bad: "ไฟล์เสียหาย",
  info: "ยังไม่ได้ห่อเป็น MKV",
};

/** เหตุที่อ่านไฟล์ไม่ได้ ไฟล์ว่างบอกตรง ๆ */
export const brokenText = (m: Movie) =>
  m.size === 0 ? "อ่านไฟล์ไม่ได้ ไฟล์ว่างเปล่า 0 ไบต์ ต้องหาไฟล์ใหม่" : (m.error ?? "อ่านไฟล์ไม่ได้");

/** ป้ายของจุดสีบนปกแต่ละเรื่อง จุดเหลืองบอกเหตุของเรื่องนั้น (AUDIT ข้อ 61 · เดิมทุกเรื่องขึ้นว่ายังไม่เคยตรวจหรือไฟล์เปลี่ยน ทั้งที่บางเรื่องแค่ถึงเวลาตรวจซ้ำ) */
export function labelOf(m: Movie, reminderDays: number): string {
  const k = kindOf(m, reminderDays);
  if (m.error && !m.missing) return brokenText(m);
  if (k !== "warn") return SHELF_LABEL[k];
  if (m.status === "unchecked") return "ควรตรวจ ยังไม่เคยตรวจ";
  if (m.status === "changed") return "ควรตรวจ ไฟล์เปลี่ยนไปหลังตรวจครั้งก่อน";
  if (m.status === "partial") return "ควรตรวจ ตรวจแบบเร็วได้บางส่วน";
  return "ควรตรวจ ถึงเวลาตรวจซ้ำ";
}

/** คำในตาราง */
export const TABLE_LABEL: Record<Kind, string> = { ok: "สมบูรณ์", warn: "ควรตรวจ", bad: "เสียหาย", info: "ยังไม่ได้ห่อ MKV" };

/** ลำดับ สภาพไฟล์ ที่เสียขึ้นก่อน */
export const KIND_ORDER: Record<Kind, number> = { bad: 0, warn: 1, info: 2, ok: 3 };

/** เวลาที่คาดของการตรวจ จากขนาดและความยาวจริงของไฟล์ (แผน ค่าที่ต้นแบบยังไม่กำหนด ข้อความตรวจแบบเร็ว)
    ตรวจแบบเร็ว = อ่านทั้งไฟล์คำนวณ SHA-256 · ฮาร์ดดิสก์ราว 120 MB ต่อวินาที (ลองแล้ว SSD 410 · TECH-REVIEW)
    ตรวจละเอียด = ถอดภาพเสียงทุกช่วง ราว 15–30 เท่าของความเร็วเล่นจริง (วัดจริงกับวิดีโอ 1080p ยาว 4 นาที 21 วินาที)
    หน้าตรวจไฟล์ใช้ค่าเดียวกัน · เดิมชั้นวางใช้ 20–40 เท่า หน้าตรวจไฟล์ใช้ 15–30 เรื่องเดียวกันขึ้นเลขไม่ตรงกัน (ผู้ช่วยตรวจสเปกเจอ) */
export const FULL_SPEED = { slow: 15, fast: 30 };
