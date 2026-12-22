/* คำบอกผลเทียบรูปกับข้อมูลไฟล์รูป ใช้ร่วมกันในหน้าตรวจทานปกและหน้าต่างเทียบข้อมูลจากทุกเว็บ (BUGS ข้อ 998.1) */
import type { ImgCompare } from "./api";

export const VERDICT: Record<string, string> = { same: "รูปเดียวกัน", near: "ใกล้กัน", different: "คนละรูป" };

/** บิตของลายนิ้วมือภาพ (imghash.rs) เทียบสองแบบ แบบที่ต่างมากกว่าเป็นตัวตัดสิน จึงบอกตัวนั้น */
const HASH_BITS = 64;
export const bitsApart = (c: ImgCompare): number => Math.max(c.dhash, c.ahash);
/** เหมือนกันกี่เปอร์เซ็นต์ */
export const alikePct = (c: ImgCompare): number => Math.round(((HASH_BITS - bitsApart(c)) / HASH_BITS) * 100);

/** ชื่อไฟล์กับโฟลเดอร์จากที่อยู่เต็ม ให้แผงข้อมูลรูป */
export const fileInfo = (path: string): { name: string; storage: string; format: string } => {
  const at = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")),
    name = path.slice(at + 1);
  return { name, storage: path.slice(0, Math.max(0, at)), format: name.slice(name.lastIndexOf(".") + 1).toUpperCase() };
};
