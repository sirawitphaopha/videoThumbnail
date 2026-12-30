/* แก้ชื่อนักแสดงหนึ่งคนให้เปลี่ยนทุกเรื่องในคลัง ชื่อโรมัน ชื่อญี่ปุ่น คำอ่าน (BUGS ข้อ 1437 พี่กัน "ผู้ใช้อยากจะแก้ชื่อนักแสดงคนนี้")
   ฝั่ง Rust แก้ข้อมูลหนังและจดไว้ใช้ตอนดึงใหม่ (actress_fix.rs) ที่นี่ย้ายรูป ประวัติ คนที่ชอบ ชื่ออื่น ที่เก็บตามชื่อเดิม */
import { bareKanji } from "./actressPeople";
import { mainPatch, type MainPatch } from "./actressMain";
import { javApi, type Actress, type ActressProfile } from "./api";
import { japaneseName } from "./japaneseName";
import { kanaToHepburn, latinName, looseRomaji, nameReading } from "./kana";
import { fromProfile } from "./nameReaders";

export type Names = { roman: string; kanji: string; kana: string };

const tidy = (s: string) => s.trim().replace(/\s+/g, " ");
/** คำอ่านเก็บติดกันแบบที่เว็บส่งมา ช่องว่างใช้บอกจุดแบ่งตอนแปลงเท่านั้น */
export const tidyNames = (n: Names): Names => ({
  roman: tidy(n.roman),
  kanji: tidy(n.kanji),
  kana: n.kana.replace(/\s+/g, ""),
});

/** ชื่อที่อยู่ในข้อมูลหนังตอนนี้ กับชื่อที่เติมไว้ให้ในช่องกรอก ช่องที่หนังไม่มีใช้จากประวัติ · ไม่มีหนังของคนนี้ได้ null */
export function namesNow(
  name: string,
  acts: Actress[],
  profiles: Record<string, ActressProfile>,
): { old: Names; start: Names } | null {
  // ชื่อเก่าของคนเดียวกันอยู่ในกลุ่มด้วย แก้เฉพาะชื่อที่แสดงอยู่
  const mine = acts.filter((a) => (a.romaji || a.name) === name);
  const one = mine.find((a) => a.kanji) ?? mine[0] ?? acts[0];
  if (!one) return null;
  const roman = one.romaji || one.name;
  const kana = acts.find((a) => a.kana && bareKanji(a.kanji) === bareKanji(one.kanji))?.kana ?? "";
  const kanji = one.kanji || japaneseName(one, profiles);
  return {
    old: { roman, kanji: one.kanji, kana },
    start: { roman, kanji, kana: kana || fromProfile({ ...one, kanji }, profiles)?.kana || "" },
  };
}

/** ช่องไหนกรอกไม่ถูก บอกใต้ช่องนั้น */
export function nameProblems(n: Names): Partial<Names> {
  const out: Partial<Names> = {};
  if (!n.roman.trim()) out.roman = "ต้องใส่ชื่อโรมัน";
  else if (!/^[A-Za-zÀ-ž][A-Za-zÀ-ž .'’-]*$/.test(n.roman.trim())) out.roman = "ชื่อโรมันใช้ตัวอักษรอังกฤษ";
  if (/[^\u3040-\u30ff\s・]/.test(n.kana)) out.kana = "คำอ่านใช้ฮิรางานะหรือคาตาคานะ";
  return out;
}

/** แปลงคำอ่านเป็นชื่อโรมัน นามสกุลขึ้นก่อน (พี่กัน "กดแล้วมันเจเนเรตกลายเป็นอักษรโรมันได้เลย" ข้อ 1437.1)
 *  เว้นวรรคในคำอ่านแบ่งตรงนั้น ไม่เว้นวรรคแบ่งตามชื่อโรมันที่มีอยู่ แบ่งไม่ได้ได้คำเดียว */
export function romanFrom(n: Names): string {
  const parts = n.kana.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return nameReading(n.kana, n.kanji, [n.roman]);
  return parts
    .map((x) => kanaToHepburn(x, n.kanji))
    .map((x) => x.slice(0, 1).toUpperCase() + x.slice(1))
    .join(" ");
}

export type Reading = "same" | "differs" | "joined";
/** คำอ่านกับชื่อโรมันที่กรอกไว้เข้ากันไหม joined คือชื่อโรมันยังติดกันเป็นคำเดียว · ยังไม่มีให้เทียบได้ null */
export function readingCheck(n: Names): Reading | null {
  if (!n.kana.trim() || !n.roman.trim() || nameProblems(n).kana) return null;
  // ชื่อในวงการที่เป็นตัวอังกฤษหรือชื่อฝรั่ง (JULIA ジューン・ラブジョイ) ไม่ได้ถอดมาจากคำอ่าน
  if (latinName(n.kanji) || n.kanji.includes("・")) return null;
  if (looseRomaji(kanaToHepburn(n.kana, n.kanji)) !== looseRomaji(n.roman)) return "differs";
  return n.roman.trim().includes(" ") || n.kana.trim().length < 5 ? "same" : "joined";
}

/** ชื่อโรมันนี้เป็นของคนอื่นในคลังอยู่แล้วไหม คืนชื่อญี่ปุ่นของคนนั้น */
export function takenBy(n: Names, old: Names, all: Actress[]): string {
  const roman = n.roman.trim().toLowerCase(),
    own = [bareKanji(n.kanji), bareKanji(old.kanji)];
  return (
    all.find((a) => a.kanji && a.romaji.trim().toLowerCase() === roman && !own.includes(bareKanji(a.kanji)))?.kanji ??
    ""
  );
}

type Kept = Parameters<typeof mainPatch>[0];

/** ย้ายของที่เก็บตามชื่อเดิมในค่าตั้ง ชื่อเดิมไม่กลายเป็นชื่ออื่น เพราะเป็นชื่อที่ผิด */
export function movedPatch(cur: Kept, old: string, next: string, files: [string, string][]): MainPatch {
  const swap = (s: string) => (s === old ? next : s);
  const aliases = Object.fromEntries(
    Object.entries(cur.aliases ?? {}).map(([k, v]) => [
      swap(k),
      [...new Set(v.map(swap))].filter((x) => x !== swap(k)),
    ]),
  );
  return { ...mainPatch({ photos: cur.photos, favs: cur.favs }, old, next, [], files), javActressAliases: aliases };
}

/** บันทึกชื่อใหม่ คืนจำนวนเรื่องที่แก้กับค่าตั้งที่ต้องบันทึกตาม ชื่อโรมันไม่เปลี่ยนไม่มีอะไรต้องย้าย */
export async function saveNames(
  old: Names,
  next: Names,
  cur: Kept,
): Promise<{ films: number; patch: MainPatch | null }> {
  const films = await javApi.actressFix(old, next);
  if (old.roman === next.roman) return { films, patch: null };
  const files = await javApi.actressSetMain(old.roman, next.roman);
  return { films, patch: movedPatch(cur, old.roman, next.roman, files) };
}
