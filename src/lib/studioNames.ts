/* ชื่อค่ายของคลังหนังผู้ใหญ่ ญี่ปุ่นกับอังกฤษอันไหนเป็นค่ายเดียวกัน (BUGS ข้อ 1386)
   ตารางมาจากฝั่ง Rust ซึ่งดูจากหนังเรื่องเดียวกันที่แต่ละเว็บเรียก (app/javmeta/studios.rs) · ยังโหลดไม่เสร็จ ทุกชื่อเป็นค่ายของตัวเอง */
import { javApi, type Studio } from "./api";

/** เครื่องหมาย เว้นวรรค ตัวพิมพ์ และตัวเต็มครึ่ง ไม่ทำให้เป็นคนละค่าย ตรงกับ key_of ฝั่ง Rust */
const plain = (name: string) =>
  name
    .normalize("NFKC")
    .replace(/[^\p{Alphabetic}\p{N}]/gu, "")
    .toLowerCase() || name;

let table = new Map<string, Studio>();
export function setStudios(list: Studio[]) {
  table = new Map(list.flatMap((s) => s.names.map((n) => [plain(n), s] as const)));
}
export const loadStudios = () => javApi.studioNames().then(setStudios);

const find = (name: string) => table.get(plain(name));
/** ชื่อนี้อยู่ในตารางแล้ว */
export const knownStudio = (name: string) => !name.trim() || !!find(name);

/** รหัสของค่าย ใช้เทียบว่าเป็นค่ายเดียวกันไหม */
export function studioKey(name: string): string {
  const s = find(name);
  return plain(s ? s.en || s.ja : name);
}
/** ชื่อที่ขึ้นจอ อังกฤษก่อน ไม่มีชื่ออังกฤษที่ยืนยันได้ใช้ชื่อญี่ปุ่น · ค่ายเดียวกันได้คำเดียวกันเสมอ */
export function studioName(name: string): string {
  const s = find(name);
  return s ? s.en || s.ja : name.trim();
}
/** ชื่อญี่ปุ่นของค่าย ว่างถ้าไม่มีหรือเหมือนชื่อที่ขึ้นจอ */
export function studioJa(name: string): string {
  const s = find(name);
  return s?.en ? s.ja : "";
}
/** สองภาษาในบรรทัดเดียว MOODYZ (ムーディーズ) */
export function studioBoth(name: string): string {
  const ja = studioJa(name);
  return studioName(name) + (ja && ` (${ja})`);
}
/** ทุกแบบที่เขียนได้ ใช้ในช่องค้นหา พิมพ์ภาษาไหนก็เจอ */
export const studioWords = (name: string) => [...new Set([name, ...(find(name)?.names ?? [])])].join(" ");
