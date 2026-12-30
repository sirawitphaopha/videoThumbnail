/* เรียงคลังหนังผู้ใหญ่ตามค่าย และชื่อบนป้ายคั่นของชั้นกล่องดีวีดี (BUGS ข้อ 1385)
   ค่ายที่มีไม่กี่เรื่องรวมไว้ป้ายเดียวท้ายชั้น ป้ายที่กว้างเท่ากล่องใบเดียวอ่านไม่ออก · ในค่ายเดียวกันเรียงตามรหัส */
import type { JavMeta, Movie } from "../../lib/api";
import { studioJa, studioKey, studioName } from "../../lib/studioNames";
import { byName } from "./common";
import type { Layout } from "./dvd/dvdLayout";

export const OTHER = "ค่ายอื่น ๆ";
export const NO_STUDIO = "ไม่รู้ค่าย";
const NO_DATE = "ไม่รู้ปีที่ออก";
/** มีไม่เกินเท่านี้นับเป็นค่ายเล็ก */
const FEW = 2;

type Jav = Record<string, JavMeta>;
const studioOf = (jav: Jav, m: Movie) => jav[m.id]?.studio?.trim() ?? "";

/** ชื่อป้ายของแต่ละเรื่อง · นับจากทั้งคลัง กรองเหลือเรื่องเดียวค่ายใหญ่ก็ยังขึ้นชื่อตัวเอง */
export function studioLabels(all: readonly Movie[], jav: Jav): (m: Movie) => string {
  const spelled = new Map<string, Map<string, number>>();
  for (const m of all) {
    const name = studioName(studioOf(jav, m));
    if (!name) continue;
    const seen = spelled.get(studioKey(name)) ?? new Map<string, number>();
    seen.set(name, (seen.get(name) ?? 0) + 1);
    spelled.set(studioKey(name), seen);
  }
  const sizes = [...spelled].map(([key, seen]) => [key, [...seen.values()].reduce((a, b) => a + b, 0)] as const),
    small = new Set(sizes.filter(([, n]) => n <= FEW).map(([key]) => key));
  // ค่ายเล็กค่ายเดียวไม่ต้องรวมกับใคร
  if (small.size < 2) small.clear();
  // ต่างกันแค่ตัวพิมพ์ ใช้แบบที่เจอบ่อยสุด
  const shown = new Map([...spelled].map(([key, seen]) => [key, [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""]));
  return (m) => {
    const name = studioOf(jav, m);
    if (!name) return NO_STUDIO;
    return small.has(studioKey(name)) ? OTHER : (shown.get(studioKey(name)) ?? name);
  };
}

const rank = (label: string) => (label === NO_STUDIO ? 2 : label === OTHER ? 1 : 0);
/** ตัวเทียบตัวเดียวใช้ซ้ำ สร้างใหม่ทุกครั้งที่เทียบ คลังพันกว่าเรื่องช้าหลายสิบมิลลิวินาที */
export const natural = new Intl.Collator("ja", { numeric: true }).compare;

/** ตามรหัสที่เห็นใต้ปก เรื่องที่ไม่รู้รหัสอยู่ท้ายเสมอ (BUGS ข้อ 1424.2) */
export function sortByCode(list: readonly Movie[], codeOf: (m: Movie) => string, asc: boolean): Movie[] {
  const turn = asc ? 1 : -1;
  return list
    .map((m) => ({ m, code: codeOf(m).toUpperCase() }))
    .sort((a, b) => +!a.code - +!b.code || turn * natural(a.code, b.code) || byName(a.m, b.m))
    .map((x) => x.m);
}

/** ตามค่าย แล้วตามรหัส · ค่ายเล็กกับเรื่องที่ไม่รู้ค่ายอยู่ท้าย */
export function sortByStudio(list: readonly Movie[], all: readonly Movie[], jav: Jav): Movie[] {
  const label = studioLabels(all, jav);
  return list
    .map((m) => ({ m, label: label(m), studio: studioName(studioOf(jav, m)), code: jav[m.id]?.code ?? "" }))
    .sort(
      (a, b) =>
        rank(a.label) - rank(b.label) ||
        natural(a.label, b.label) ||
        (a.label === OTHER ? natural(a.studio, b.studio) : 0) ||
        natural(a.code, b.code) ||
        byName(a.m, b.m),
    )
    .map((x) => x.m);
}

/** ป้ายคั่นตามการเรียง ค่ายหรือปีที่ออก · เรียงแบบอื่นไม่มีป้าย */
export function shelfLabels(list: readonly Movie[], all: readonly Movie[], jav: Jav, sort: string): string[] {
  if (sort === "studio") return list.map(studioLabels(all, jav));
  const year =
    sort === "release" || sort === "release-asc"
      ? (m: Movie) => jav[m.id]?.releaseDate?.slice(0, 4)
      : sort === "year"
        ? (m: Movie) => m.year?.toString()
        : null;
  return list.map((m) => (year ? year(m) || NO_DATE : ""));
}

/** ป้ายค่ายมีชื่อญี่ปุ่นต่อท้าย · เรียงแบบอื่นป้ายไม่ใช่ชื่อค่าย ไม่เติม */
export const twoNames = (l: Layout, sort: string): Layout =>
  sort === "studio" ? { ...l, signs: l.signs.map((x) => ({ ...x, sub: studioJa(x.label) })) } : l;
