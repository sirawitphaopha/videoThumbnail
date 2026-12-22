/* นับอักษรญี่ปุ่นทุกตัวในคลัง จากชื่อนักแสดงกับชื่อเรื่อง (BUGS ข้อ 1037.1 พี่กัน "นับอักษรญี่ปุ่นทุกตัว จากชื่อนักแสดง จากชื่อเรื่อง")
   ชื่อนักแสดงนับคนละครั้ง คนที่เล่นหลายสิบเรื่องไม่ดันตัวเลข · ชื่อเรื่องนับทุกตัวที่เจอ รหัสเดียวกันหลายไฟล์นับครั้งเดียว */
import { bareKanji } from "./actressPeople";
import type { JavMeta } from "./api";

export const KINDS = [
  { id: "kanji", label: "คันจิ" },
  { id: "hira", label: "ฮิรางานะ" },
  { id: "kata", label: "คาตาคานะ" },
] as const;
export type CharKind = (typeof KINDS)[number]["id"];

/** อักษรญี่ปุ่นชนิดไหน ตัวอื่นได้ null · 々 นับเป็นคันจิ ขีดเสียงยาว ー เป็นคาตาคานะ */
export function kindOf(c: string): CharKind | null {
  if (/^[\p{Script=Han}々]$/u.test(c)) return "kanji";
  if (/^[\u3041-\u3096]$/.test(c)) return "hira";
  if (/^[\u30a1-\u30faー]$/.test(c)) return "kata";
  return null;
}
/** มีคันจิอยู่ในข้อความไหม */
export const hasKanji = (s: string) => /[\p{Script=Han}々]/u.test(s);

/** names ชื่อนักแสดงที่ใช้ตัวนี้ · titles จำนวนครั้งในชื่อเรื่อง · codes รหัสเรื่องที่ใช้ตัวนี้ */
export type CharUse = { char: string; kind: CharKind; names: string[]; titles: number; codes: string[] };
export type Tally = { people: number; movies: number; chars: Map<string, CharUse>; titleOf: Map<string, string> };

export function countChars(metas: JavMeta[]): Tally {
  const chars = new Map<string, CharUse>();
  const people = new Set<string>();
  const titleOf = new Map<string, string>();
  for (const m of metas) {
    for (const a of m.actresses) if (bareKanji(a.kanji)) people.add(bareKanji(a.kanji));
    const code = m.code.trim().toUpperCase() || m.movieId;
    if (!titleOf.has(code)) titleOf.set(code, m.titleOrig);
  }
  const use = (char: string): CharUse | null => {
    const kind = kindOf(char);
    if (!kind) return null;
    const old = chars.get(char);
    if (old) return old;
    const made: CharUse = { char, kind, names: [], titles: 0, codes: [] };
    chars.set(char, made);
    return made;
  };
  for (const name of people) for (const c of new Set(name)) use(c)?.names.push(name);
  for (const [code, title] of titleOf) {
    for (const c of title) {
      const u = use(c);
      if (u) u.titles++;
    }
    for (const c of new Set(title)) chars.get(c)?.codes.push(code);
  }
  // ชื่อเรื่องที่ไม่มีอักษรญี่ปุ่นเลย (ชื่ออังกฤษ) ไม่นับเป็นเรื่องที่ใช้
  const movies = [...titleOf.values()].filter((t) => [...t].some(kindOf)).length;
  return { people: people.size, movies, chars, titleOf };
}
export const totalOf = (u: CharUse | undefined) => (u ? u.names.length + u.titles : 0);
