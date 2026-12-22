/* ป้ายชื่อของนักแสดงทุกคนที่แต่ละเว็บเขียนในเรื่องหนึ่ง (BUGS ข้อ 1035.2)
   รู้ก่อนว่าเรื่องนี้มีใครเล่นบ้างจากเว็บที่ให้คำอ่านคานะ แล้วจับคู่ชื่อของแต่ละเว็บกับคนจริง ค่อยให้ nameTag บอกว่าต่างเพราะอะไร */
import { bareKanji } from "./actressPeople";
import type { Actress, ActressProfile, AliasNote, SiteBook } from "./api";
import { NAME_TAGS, nameTag, tagWeight, type NameTag, type Person } from "./nameTag";

/** เว็บที่ให้คำอ่านคานะ เรียงตามที่เชื่อ */
const WITH_KANA = ["FANZA", "libredmm", "r18.dev"];
/** ป้ายที่มีหลักฐานว่าเป็นคนนั้นจริง ใช้จับคู่ในเรื่องที่มีหลายคนได้ */
const PROVEN: (NameTag | "same")[] = ["same", "spell", "alias", "misread"];

/** ชื่อทั้งหมดของแต่ละคนจากประวัติ minnano-av หาด้วยชื่อญี่ปุ่นชื่อไหนก็ได้ · ชื่อที่ตรงหลายคนไม่ใช้ */
export type Known = Map<string, AliasNote[]>;
export function knownNames(profiles: Record<string, ActressProfile>): Known {
  const out: Known = new Map();
  const pages = new Map(Object.values(profiles).map((p) => [p.url || p.kanji, p]));
  for (const p of pages.values()) {
    const names = [{ name: p.kanji, kana: p.kana, roman: p.roman, note: "" }, ...(p.aliasNotes ?? [])];
    for (const key of new Set(names.map((n) => keyOf(n.name)).filter(Boolean))) out.set(key, out.has(key) ? [] : names);
  }
  return out;
}

/** กุญแจของชื่อญี่ปุ่น ไม่รวมวงเล็บ · ชื่อในวงการที่เป็นตัวอังกฤษ MIYABI ก็หาเจอ */
const keyOf = (s: string) => bareKanji(s) || (s.split(/[（(]/)[0] ?? "").trim().toLowerCase();
const inside = (s: string) => /[（(](.+?)[）)]/.exec(s)?.[1] ?? "";
const samePerson = (a: Actress, kanji: string, id: number) =>
  (!!a.dmmId && a.dmmId === id) || (!!kanji && keyOf(a.kanji) === kanji);

type Star = Person & { id: number; key: string };
/** คนที่เล่นเรื่องนี้ จากเว็บที่ให้คำอ่าน */
function starsOf(book: SiteBook, known: Known): Star[] {
  const out: Star[] = [];
  for (const site of WITH_KANA)
    for (const a of book.sites[site]?.meta.actresses ?? []) {
      if (!a.kana?.trim()) continue;
      const key = keyOf(a.kanji);
      if (out.some((s) => samePerson(a, s.key, s.id))) continue;
      // ชื่อเดิมที่เว็บเขียนในวงเล็บ 美谷朱音（美谷朱里）
      const old = inside(a.kanji) ? [{ name: inside(a.kanji), kana: inside(a.kana), roman: "", note: "" }] : [];
      out.push({ kanji: a.kanji, kana: a.kana, known: [...(known.get(key) ?? []), ...old], id: a.dmmId ?? 0, key });
    }
  return out;
}

/** ป้ายของทุกคนที่เว็บนี้เขียน เรียงตามลำดับในเว็บ · มีชื่อโรมันแต่บอกไม่ได้ว่าเป็นใครได้ unknown (BUGS ข้อ 1035.7) */
function tagSite(cast: Actress[], stars: Star[]): (NameTag | null)[] {
  const tags: (NameTag | null)[] = cast.map(() => null);
  const free = new Set(stars);
  // ลบตัวที่จับคู่แล้วระหว่างไล่ได้ Set ไม่ข้ามตัวถัดไป
  const left = new Set(cast.keys());
  const settle = (i: number, star: Star) => {
    const got = nameTag(cast[i]!, star);
    tags[i] = got === "same" ? null : got;
    free.delete(star);
    left.delete(i);
  };
  for (const i of left) {
    const star = stars.find((s) => samePerson(cast[i]!, s.key, s.id));
    if (star) settle(i, star);
  }
  for (const want of PROVEN)
    for (const i of left) {
      const star = [...free].find((s) => nameTag(cast[i]!, s) === want);
      if (star) settle(i, star);
    }
  // เหลือฝั่งละคนเดียว เป็นคนเดียวกันแน่หรือเว็บเขียนคนอื่นมา ทั้งสองแบบควรติดป้าย · เหลือหลายคนจับคู่ไม่ได้
  if (left.size === 1 && free.size === 1) settle([...left][0]!, [...free][0]!);
  for (const i of left) if (cast[i]!.romaji.trim()) tags[i] = "unknown";
  return tags;
}

/** ป้ายของทุกเว็บในเรื่องหนึ่ง */
export type CastTags = Record<string, (NameTag | null)[]>;
export function castTags(book: SiteBook | null, known: Known): CastTags {
  if (!book) return {};
  const stars = starsOf(book, known);
  return Object.fromEntries(Object.entries(book.sites).map(([s, x]) => [s, tagSite(x.meta.actresses, stars)]));
}

/** ป้ายหนักสุดในช่อง ใช้เป็นสีของช่อง */
export function heaviest(tags: (NameTag | null)[] = []): NameTag | null {
  return tags.reduce((a, b) => (tagWeight(b) > tagWeight(a) ? b : a), null);
}
export const tagLabel = (t: NameTag) => NAME_TAGS.find((x) => x.id === t)!.label;
