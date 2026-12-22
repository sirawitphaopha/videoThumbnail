/* ใครเป็นคนเดียวกันบ้าง ดูจากหลักฐานที่แน่นกว่าตัวสะกด (BUGS ข้อ 985.1 พี่กัน "แก้ตามที่เสนอ")
   ① เปลี่ยนชื่อในวงการ รายชื่ออื่นในประวัติ minnano-av บอกว่าเป็นคนเดียวกัน 真白みのり กับ 白鳥えみか
   ② ชื่อโรมันตรงกันแต่คนละคน คันจิกับเลขนักแสดง DMM ต่างกัน 夏目彩春 กับ 夏目いろは ต่อคันจิท้ายชื่อให้แยกออก
   ใช้โดยตัวรวมชื่อ actressAlias.ts */
import type { Actress, ActressProfile } from "./api";
import { soundKey } from "./phonetic";

/** ชื่อญี่ปุ่นไม่รวมวงเล็บกับช่องว่าง · ชื่อที่เป็นอักษรโรมันได้ค่าว่าง */
export function bareKanji(s: string): string {
  const t = (s.split(/[（(]/)[0] ?? "").replace(/\s+/g, "");
  return /^\p{ASCII}*$/u.test(t) ? "" : t;
}

/** กุญแจเสียงของชื่อสองคำขึ้นไป ไม่สนลำดับคำ · ชื่อคำเดียวซ้ำกันง่าย ได้ค่าว่าง */
function wordsKey(roman: string): string {
  const w = soundKey(roman).split(" ").filter(Boolean);
  return w.length < 2 ? "" : w.sort().join(" ");
}

/** หาว่านักแสดงคนนี้คือประวัติไหนของ minnano-av · คืนเลขลำดับประวัติ ไม่รู้หรือตรงหลายคนคืน -1
 *  มีคันจิเทียบคันจิอย่างเดียว · ไม่มีคันจิ (ชื่อจาก JavLibrary) ค่อยเทียบเสียงชื่อโรมัน */
export function personFinder(profiles: Record<string, ActressProfile>): (a: Actress) => number {
  const byKanji = new Map<string, number>();
  const byRoman = new Map<string, number>();
  const put = (m: Map<string, number>, k: string, i: number) => {
    if (k) m.set(k, m.has(k) && m.get(k) !== i ? -1 : i);
  };
  // คนเดียวกันถูกบันทึกไว้หลายชื่อ หน้าเว็บเดียวกันนับเป็นคนเดียว
  const pages = [...new Map(Object.values(profiles).map((p) => [p.url || p.kanji, p])).values()];
  pages.forEach((p, i) => {
    for (const n of [{ name: p.kanji, roman: p.roman }, ...(p.aliasNotes ?? [])]) {
      const key = wordsKey(n.roman);
      if (!key) continue;
      put(byKanji, bareKanji(n.name), i);
      put(byRoman, key, i);
    }
  });
  return (a) => {
    const k = bareKanji(a.kanji);
    return (k ? byKanji.get(k) : byRoman.get(wordsKey(a.romaji || a.name))) ?? -1;
  };
}

/** กุญแจของนักแสดงหนึ่งชื่อโรมันหนึ่งคันจิ */
export const apartKey = (a: Actress) => `${a.romaji.trim().toLowerCase()}|${bareKanji(a.kanji)}`;

/** คนละคนที่ชื่อโรมันตรงกันเป๊ะ คืนชื่อที่ต่อคันจิแล้ว · เลข DMM น้อยสุดคือคนที่มาก่อน ใช้ชื่อเดิมไม่ต่อ
 *  ต้องรู้เลข DMM ทั้งคู่และต่างกัน และมินนาโนไม่ได้บอกว่าเป็นคนเดียวกัน ไม่งั้นไม่แยก */
export function apartNames(all: Actress[], person: (a: Actress) => number): Map<string, string> {
  const byRoman = new Map<string, Map<string, Actress>>();
  for (const a of all) {
    const k = bareKanji(a.kanji);
    if (!k || !a.dmmId || !a.romaji.trim()) continue;
    const key = a.romaji.trim().toLowerCase();
    const g = byRoman.get(key) ?? new Map<string, Actress>();
    if (!g.has(k)) g.set(k, a);
    byRoman.set(key, g);
  }
  const out = new Map<string, string>();
  for (const g of byRoman.values()) {
    const [first, ...rest] = [...g.values()].sort((a, b) => (a.dmmId ?? 0) - (b.dmmId ?? 0));
    if (!first) continue;
    for (const a of rest) {
      const same = person(a) >= 0 && person(a) === person(first);
      if (a.dmmId !== first.dmmId && !same) out.set(apartKey(a), `${a.romaji.trim()} (${bareKanji(a.kanji)})`);
    }
  }
  return out;
}
