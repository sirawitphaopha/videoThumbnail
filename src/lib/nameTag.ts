/* ป้ายบอกว่าชื่อโรมันที่เว็บเขียนต่างจากชื่อจริงเพราะอะไร (BUGS ข้อ 1035 1035.1)
   ตัวตั้งคือคำอ่านคานะกับคันจิที่ FANZA libredmm r18.dev ให้มา ไม่มีคานะบอกไม่ได้ ไม่ติดป้าย
   เรียงจากหลักฐานแน่นไปหลวม ห้ามสลับ อ่านเสียงเดียวกันก่อน แล้วชื่ออื่นที่รู้ แล้วค่อยดูว่าอ่านจากคันจิเดียวกันได้ไหม */
import type { Actress, AliasNote } from "./api";
import { bareKanji } from "./actressPeople";
import { foreignSpelling } from "./foreignNames";
import { kanaSplit, kanaToHepburn, latinName } from "./kana";
import { readsAs } from "./kanjiReading";
import { nameSound } from "./nameSound";

/** เรียงจากเบาไปหนัก ช่องที่มีหลายคนใช้สีของตัวหลังสุด */
export const NAME_TAGS = [
  { id: "spell", label: "สะกดคนละแบบ", hint: "เสียงเดียวกัน แค่สะกดคนละระบบ เช่น Kujo กับ Kujou" },
  { id: "alias", label: "อีกชื่อ", hint: "คนเดียวกัน เว็บใช้ชื่อเก่าหรือชื่อใหม่ของเขา" },
  { id: "unknown", label: "เทียบไม่ได้", hint: "ไม่มีคำอ่านคานะของคนนี้ให้เทียบ หรือเล่นกันหลายคนจนบอกไม่ได้ว่าเป็นใคร" },
  { id: "typo", label: "สะกดเพี้ยน", hint: "ต่างจากเสียงจริงหนึ่งถึงสองตัวอักษร และอ่านจากคันจิแบบนั้นไม่ได้" },
  { id: "misread", label: "อ่านคันจิผิด", hint: "คันจิชุดเดียวกัน แต่เว็บเลือกเสียงอ่านไม่ตรงกับเจ้าตัว" },
  { id: "other", label: "คนละชื่อ", hint: "หาที่มาของชื่อนี้ไม่เจอ ควรเปิดดูเอง" },
] as const;
export type NameTag = (typeof NAME_TAGS)[number]["id"];
export const tagWeight = (t: NameTag | null) => NAME_TAGS.findIndex((x) => x.id === t);

const TYPO = 2;
const FULL_NAME = 5;
/** ชื่อฝรั่งเขียนเป็นคาตาคานะแล้วเสียงเพี้ยนไปมาก ยอมต่างได้ครึ่งชื่อ ラブジョイ กับ Lovejoy */
const FOREIGN = 0.5;
const clean = (s: string) => (s.split(/[（([]/)[0] ?? "").trim();
const orders = (roman: string) => {
  const w = roman.split(/\s+/).filter(Boolean);
  return [w, [...w].reverse()].map((x) => x.join(" "));
};

/** จำนวนตัวอักษรที่ต้องแก้ให้สองคำเหมือนกัน (Levenshtein) */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1])));
    row = next;
  }
  return row[b.length]!;
}

/** คนที่เว็บเขียนถึง · known ชื่ออื่นของคนนี้จากประวัติ minnano-av */
export type Person = { kanji: string; kana: string; known: AliasNote[] };

/** ชื่อที่เว็บเขียนเทียบกับคนนี้ · same ตรงกัน · null ไม่มีของให้เทียบ บอกไม่ได้ */
export function nameTag(web: Actress, real: Person): NameTag | "same" | null {
  const roman = clean(web.romaji || web.name);
  const kana = clean(real.kana).replace(/\s+/g, "");
  const shown = clean(real.kanji);
  const kanji = bareKanji(shown);
  if (!kana || !/[a-z]/i.test(roman)) return null;
  // ชื่อในวงการเป็นตัวอังกฤษอยู่แล้ว AIKA EMILY
  if (latinName(shown).toLowerCase() === roman.toLowerCase()) return "same";

  const spoken = kanaToHepburn(kana, kanji);
  // คำเดียวแต่คำอ่านยาวเท่าชื่อเต็ม คือเว็บเขียนนามสกุลกับชื่อติดกัน Imamurahinano · 佐知子 Sachiko เป็นชื่อท่อนเดียวจริง
  const glued = !roman.includes(" ") && [...kana].length >= FULL_NAME;
  if (!glued && orders(roman).some((x) => x.replaceAll(" ", "").toLowerCase() === spoken)) return "same";
  const target = nameSound(spoken);
  const gap = Math.min(...orders(roman).map((x) => distance(nameSound(x), target)));
  // ชื่อฝรั่งเขียนตามตัวสะกดเดิมของภาษาเขา Alice กับ Arisu · ジューン・ラブジョイ กับ June Lovejoy
  const foreign = /^[\u30a0-\u30ff・･\s]+$/.test(shown) && gap <= target.length * FOREIGN;
  if (foreign || readsAs(kana, roman) || kanaSplit(kana, roman, kanji) || foreignSpelling(kana, roman)) return "spell";

  const sameAs = (n: { name: string; kana: string; roman: string }) =>
    readsAs(clean(n.kana), roman) ||
    (!!n.roman && orders(roman).some((x) => nameSound(x) === nameSound(clean(n.roman))));
  if (real.known.some(sameAs) || web.aliases.some((x) => readsAs(kana, clean(x)))) return "alias";
  if (kanji && readsAs(kanji, roman)) return "misread";
  if (real.known.some((n) => readsAs(bareKanji(n.name), roman))) return "alias";
  return gap <= TYPO ? "typo" : "other";
}
