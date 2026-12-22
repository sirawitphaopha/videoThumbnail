/* ข้อมูลของฟอนต์หนึ่งตัวที่ scripts/font-facts.mjs อ่านจากไฟล์จริง และการแบ่งกลุ่มอักษร (BUGS ข้อ 1036) */
import type { FontId } from "./list";

export type FontFile = { sub: string; file: string; size: number; glyphs: number };
export type FontStyle = { w: number; italic: boolean; files: FontFile[] };
export type FontAxis = { tag: string; min: number; def: number; max: number };
export type FontFacts = {
  id: FontId;
  pkg: string;
  pkgVersion: string;
  container: string;
  subsets: Record<string, string>;
  styles: FontStyle[];
  file: string;
  name: Partial<
    Record<
      "family" | "full" | "ps" | "version" | "unique" | "copyright" | "trademark" | "maker" | "license" | "licenseUrl",
      string
    >
  >;
  upm: number;
  created: string;
  modified: string;
  ascent: number;
  descent: number;
  gap: number;
  cap: number;
  x: number;
  avg: number;
  fsType: number;
  panose: string;
  vendor: string;
  angle: number;
  mono: boolean;
  glyphs: number;
  outline: string;
  hinted: boolean;
  vertical: boolean;
  gsub: string[];
  gpos: string[];
  axes: FontAxis[];
  count: number;
  codes: string;
};

const FILES = import.meta.glob<FontFacts>("./facts/*.json", { import: "default" });
const kept = new Map<FontId, Promise<FontFacts>>();
export function loadFacts(id: FontId): Promise<FontFacts> {
  const was = kept.get(id);
  if (was) return was;
  const load = FILES[`./facts/${id}.json`];
  if (!load) return Promise.reject(new Error(`ไม่มีข้อมูลของฟอนต์ ${id}`));
  const p = load();
  kept.set(id, p);
  p.catch(() => kept.delete(id));
  return p;
}

/** แกะรหัสอักษรที่ย่อไว้ ช่วงละ ระยะจากตัวก่อนหน้า.จำนวนตัวที่ต่อกัน ฐาน 36 */
export function unpackCodes(text: string): number[] {
  const out: number[] = [];
  let was = 0;
  for (const part of text.split(" ")) {
    const [gap = "0", more = "0"] = part.split(".");
    const from = was + parseInt(gap, 36);
    was = from + parseInt(more, 36);
    for (let c = from; c <= was; c++) out.push(c);
  }
  return out;
}

export type GroupId = "thai" | "hira" | "kata" | "kanji" | "wide" | "latin" | "num" | "greek" | "cyr" | "sym";
/** กลุ่มอักษรเรียงตามที่ขึ้นบนจอ ตัวที่ไม่เข้ากลุ่มไหนอยู่กลุ่มเครื่องหมาย */
type Group = { id: GroupId; label: string; has: (c: number) => boolean };
const SYMBOLS: Group = { id: "sym", label: "เครื่องหมาย", has: () => true };
export const GROUPS: Group[] = [
  { id: "thai", label: "ไทย", has: (c) => c >= 0xe00 && c <= 0xe7f && c !== 0xe3f },
  { id: "hira", label: "ฮิรางานะ", has: (c) => c >= 0x3040 && c <= 0x309f },
  {
    id: "kata",
    label: "คาตากานะ",
    has: (c) => (c >= 0x30a0 && c <= 0x30ff) || (c >= 0x31f0 && c <= 0x31ff) || (c >= 0xff66 && c <= 0xff9f),
  },
  {
    id: "kanji",
    label: "คันจิ",
    has: (c) =>
      (c >= 0x3005 && c <= 0x3007) ||
      (c >= 0x3400 && c <= 0x4dbf) ||
      (c >= 0x4e00 && c <= 0x9fff) ||
      (c >= 0xf900 && c <= 0xfaff) ||
      (c >= 0x20000 && c <= 0x3ffff),
  },
  {
    id: "latin",
    label: "โรมัน",
    has: (c) =>
      (c >= 0x41 && c <= 0x5a) ||
      (c >= 0x61 && c <= 0x7a) ||
      (c >= 0xc0 && c <= 0x2af && c !== 0xd7 && c !== 0xf7) ||
      (c >= 0x1d00 && c <= 0x1dbf) ||
      (c >= 0x1e00 && c <= 0x1eff) ||
      (c >= 0x2c60 && c <= 0x2c7f) ||
      (c >= 0xa720 && c <= 0xa7ff),
  },
  {
    id: "num",
    label: "ตัวเลข",
    has: (c) =>
      (c >= 0x30 && c <= 0x39) ||
      c === 0xb2 ||
      c === 0xb3 ||
      c === 0xb9 ||
      (c >= 0xbc && c <= 0xbe) ||
      (c >= 0x2070 && c <= 0x209f) ||
      (c >= 0x2150 && c <= 0x218f) ||
      (c >= 0x2460 && c <= 0x24ff),
  },
  { id: "greek", label: "กรีก", has: (c) => (c >= 0x370 && c <= 0x3ff) || (c >= 0x1f00 && c <= 0x1fff) },
  {
    id: "cyr",
    label: "ซีริลลิก",
    has: (c) =>
      (c >= 0x400 && c <= 0x52f) ||
      (c >= 0x1c80 && c <= 0x1c8f) ||
      (c >= 0x2de0 && c <= 0x2dff) ||
      (c >= 0xa640 && c <= 0xa69f),
  },
  { id: "wide", label: "เต็มความกว้าง", has: (c) => c >= 0xff00 && c <= 0xffef },
  SYMBOLS,
];
/** ลำดับในตาราง คันจิชุดที่ใช้จริง (4E00 ขึ้นไป) มาก่อนชุดขยายที่หายาก */
export const tableOrder = (a: number, b: number) => Number(rare(a)) - Number(rare(b)) || a - b;
const rare = (c: number) => (c >= 0x3400 && c <= 0x4dbf) || c >= 0xf900;
/** อักษรที่มองไม่เห็นเมื่ออยู่ตัวเดียว เช่น เว้นวรรค ตัวเชื่อม ตัวควบคุม */
export const unseen = (c: number) => /[\p{Z}\p{C}\u2800\u3164\uffa0]/u.test(String.fromCodePoint(c));
/** สระและเครื่องหมายที่ต้องเกาะตัวอื่น วางบนวงกลมประ ฟอนต์ไม่มีวงกลมใช้เว้นวรรคแทน */
export const alone = (c: number, hasRing: boolean) => {
  const ch = String.fromCodePoint(c);
  return /\p{M}/u.test(ch) ? (hasRing ? "\u25cc" : "\u00a0") + ch : ch;
};
export const groupOf = (c: number) => GROUPS.find((g) => g.has(c)) ?? SYMBOLS;

const WEIGHTS: Record<number, string> = {
  100: "Thin",
  200: "ExtraLight",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "SemiBold",
  700: "Bold",
  800: "ExtraBold",
  900: "Black",
};
export const weightName = (w: number) => WEIGHTS[w] ?? String(w);
/** น้ำหนักที่มีจริง ฟอนต์แบบปรับแกนได้ใช้ทุกขั้นร้อยในช่วงของแกน */
export function weightsOf(f: FontFacts, italic: boolean): number[] {
  const ax = f.axes.find((a) => a.tag === "wght");
  const l = f.styles.filter((s) => s.italic === italic);
  if (!ax) return l.map((s) => s.w);
  return l.length
    ? Object.keys(WEIGHTS)
        .map(Number)
        .filter((w) => w >= ax.min && w <= ax.max)
    : [];
}
export const totalSize = (f: FontFacts) => f.styles.reduce((a, s) => a + s.files.reduce((b, x) => b + x.size, 0), 0);
export const hex = (c: number) => c.toString(16).toUpperCase().padStart(4, "0");
/** แบ่งอักษรเป็นกลุ่มตามลำดับบนจอ เอาเฉพาะกลุ่มที่ฟอนต์มี */
export function splitGroups(all: number[]) {
  const m = new Map<GroupId, number[]>();
  for (const c of all) {
    const g = groupOf(c).id,
      l = m.get(g);
    if (l) l.push(c);
    else m.set(g, [c]);
  }
  return GROUPS.flatMap((g) => {
    const l = m.get(g.id);
    return l ? [{ id: g.id, label: g.label, codes: l.sort(tableOrder) }] : [];
  });
}
