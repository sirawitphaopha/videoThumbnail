// แยกชื่อไฟล์เป็นคำ แล้วบอกว่าแต่ละคำย่อมาจากอะไร แปลว่าอะไร (BUGS ข้อ 1214.1 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// ความหมายอยู่ name-words.json จดคำละครั้งใช้ได้ทุกไฟล์ · คำที่บางไฟล์แปลต่างออกไป เขียนทับที่ช่อง files
import { existsSync, readFileSync } from "node:fs";

const AT = new URL("./name-words.json", import.meta.url);
/** words คำ → [คำเต็ม, แปลไทย] · files ที่อยู่ไฟล์ → { คำ: [คำเต็ม, แปลไทย] } */
export const DICT = existsSync(AT) ? JSON.parse(readFileSync(AT, "utf8")) : { words: {}, files: {} };

/** ไฟล์โค้ดที่ต้องบอกความหมายของชื่อ */
export const isCode = (p) => /\.(rs|tsx?|mjs|js|css|ps1)$/.test(p);

/** paddle_dl.rs → paddle dl · TreeInfo.tsx → tree info · คำที่มีเลขติดอยู่ใช้ทั้งคำถ้ามีในพจนานุกรม ไม่มีก็ตัดเลขออก */
export function wordsOf(p, words = DICT.words) {
  const stem = p.slice(p.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
  const parts = stem
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  return parts.flatMap((w) => (Object.hasOwn(words, w) ? [w] : w.split(/\d+/))).filter(Boolean);
}

/** [คำ, คำเต็ม, แปลไทย] ของทุกคำในชื่อไฟล์ · คำที่ยังไม่มีความหมายคืนช่องว่าง */
export const meaningOf = (p) => wordsOf(p).map((w) => [w, ...(DICT.files[p]?.[w] ?? DICT.words[w] ?? ["", ""])]);
