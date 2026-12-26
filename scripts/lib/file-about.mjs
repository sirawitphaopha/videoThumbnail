// คำอธิบายไฟล์แบบอ่านง่าย ขึ้นหัวข้อ ไฟล์นี้ทำอะไร ในกล่องรายละเอียดไฟล์ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md ข้อ 3.3)
// เก็บที่ scripts/file-about/ ไฟล์ละพื้นที่ของโปรแกรม ไม่เขียนลงหัวไฟล์โค้ด หัวไฟล์มีไว้ให้คนแก้โค้ดอ่าน
// แต่ละไฟล์มี say ประโยคที่ขึ้นบนจอ · words จำนวนคำในไฟล์ตอนที่เขียน · kids ตอนนั้นมีกี่ไฟล์ที่แยกออกไป สองค่าหลังตัวตรวจ check-file-about.mjs ใส่ให้เอง
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../file-about/", import.meta.url));

/** ไฟล์นี้จดไว้ที่ไฟล์ไหน src-tauri/src/ocr/a.rs → rust-ocr · src/pages/shelf/A.tsx → page-shelf */
export function shelfOf(p) {
  const s = p.split("/");
  if (p.startsWith("src-tauri/")) return s.length > 3 ? `rust-${s[2]}` : "rust";
  if (s[0] !== "src") return s.length > 1 && s[0] === "scripts" ? "scripts" : "other";
  if (s[1] === "pages" && s.length > 3) return `page-${s[2]}`;
  return s.length > 2 ? `ui-${s[1]}` : "ui";
}

/** ที่อยู่ไฟล์ → { say, words, kids } ของทุกพื้นที่ */
export function readAbout() {
  if (!existsSync(DIR)) return {};
  const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
  return Object.assign({}, ...files.map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8"))));
}

/** เขียนกลับเฉพาะพื้นที่ของไฟล์ในรายการ เรียงตามที่อยู่ */
export function saveAbout(all, paths) {
  for (const shelf of new Set(paths.map(shelfOf))) {
    const mine = Object.keys(all)
      .filter((p) => shelfOf(p) === shelf)
      .sort();
    writeFileSync(
      join(DIR, `${shelf}.json`),
      JSON.stringify(Object.fromEntries(mine.map((p) => [p, all[p]])), null, 2) + "\n",
    );
  }
}

/** จำนวนคำในไฟล์ จัดบรรทัดใหม่หรือย้ายที่แล้วเลขไม่เปลี่ยน เขียนเพิ่มหรือแบ่งออกไปถึงจะเปลี่ยน */
export const wordCount = (text) => text.match(/[\p{L}\p{M}\p{N}_]+/gu)?.length ?? 0;
