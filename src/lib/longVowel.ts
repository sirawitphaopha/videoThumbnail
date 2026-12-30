/* สะกดเสียงยาวของชื่อโรมันแบบเดียวทั้งคลัง ตัดเสียงยาวทิ้งตามที่เคาะไว้ (BUGS ข้อ 520 1424.3) Ooba Ohba Ouba เป็น Oba
   ตรงกับ src-tauri/src/app/javmeta/namekit/long_vowel.rs ชุดตัวอย่างร่วมกัน longVowelCases.json แก้ที่หนึ่งแก้อีกที่ด้วย */
import { U_START, kanaToHepburn } from "./kana";

/** คำอ่านที่ขึ้นต้นด้วย う ซึ่งเจอบ่อยในนามสกุล ใช้ตอนไม่รู้คันจิ Inoue Koume Setouchi Matsuura */
const U_WORDS = ["ue", "ume", "uchi", "ura"];

/** เขียนแบบโรมันญี่ปุ่นไหม ชื่อฝรั่งอย่าง Cooper Louise ไม่แตะ */
const isJapanese = (w: string) => /^(?:c(?=[hc])|[abd-kmnopr-uwyz])*[aiueonh]$/i.test(w);

/** คำอ่านที่ う เริ่มคำใหม่ในชื่อนี้ ไม่ใช่เสียงยาวของตัวข้างหน้า */
function uWords(kanji: string): string[] {
  const own = [...kanji].flatMap((k) => U_START[k] ?? []).map((r) => kanaToHepburn(r));
  return !/[\u4e00-\u9fff]/.test(kanji) || kanji.includes("う") ? [...own, ...U_WORDS] : own;
}

function shortWord(word: string, starts: string[]): string {
  if (!isJapanese(word)) return word;
  const low = word.toLowerCase();
  let out = "";
  for (const [i, c] of [...word].entries()) {
    const rest = low.slice(i),
      prev = out.slice(-1).toLowerCase();
    const long =
      (/[ou]/.test(prev) && rest[0] === "u" && !starts.some((s) => rest.startsWith(s))) ||
      (prev === "o" && (rest[0] === "o" || /^h(?![aiueo])/.test(rest)));
    if (!long) out += c;
  }
  return out;
}

/** ตัดเสียงยาวทุกคำในชื่อ คันจิช่วยบอกว่า う ตัวไหนเริ่มคำใหม่ ว่างได้ */
export function shortLong(roman: string, kanji = ""): string {
  // ชื่อฝรั่งเขียนคาตาคานะคั่นจุด ใช้ตามที่เว็บเขียน
  if (kanji.includes("・")) return roman;
  const starts = uWords(kanji);
  return roman
    .split(" ")
    .map((w) => shortWord(w, starts))
    .join(" ");
}
