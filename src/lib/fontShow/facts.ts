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

/** ภาษาอื่นที่ฟอนต์มีอักษรหรือตัวเลข ช่วงรหัสตามบล็อกของ Unicode เครื่องหมายกับตัวเลขของภาษาไหนอยู่กับภาษานั้น (BUGS ข้อ 1311) */
const TONGUES = [
  ["armn", "อาร์เมเนีย", [0x530, 0x58f], [0xfb13, 0xfb17]],
  ["geor", "จอร์เจีย", [0x10a0, 0x10ff], [0x1c90, 0x1cbf], [0x2d00, 0x2d2f]],
  ["hebr", "ฮีบรู", [0x590, 0x5ff], [0xfb1d, 0xfb4f]],
  ["arab", "อาหรับ", [0x600, 0x6ff], [0x750, 0x77f], [0x870, 0x8ff], [0xfb50, 0xfdff], [0xfe70, 0xfefe]],
  ["thaa", "ทานะ", [0x780, 0x7bf]],
  ["deva", "ฮินดี", [0x900, 0x97f], [0xa8e0, 0xa8ff]],
  ["beng", "เบงกาลี", [0x980, 0x9ff]],
  ["guru", "ปัญจาบ", [0xa00, 0xa7f]],
  ["gujr", "คุชราต", [0xa80, 0xaff]],
  ["orya", "โอเดีย", [0xb00, 0xb7f]],
  ["taml", "ทมิฬ", [0xb80, 0xbff]],
  ["telu", "เตลูกู", [0xc00, 0xc7f]],
  ["knda", "กันนาดา", [0xc80, 0xcff]],
  ["mlym", "มลยาฬัม", [0xd00, 0xd7f]],
  ["laoo", "ลาว", [0xe80, 0xeff]],
  ["mymr", "พม่า", [0x1000, 0x109f], [0xa9e0, 0xa9ff], [0xaa60, 0xaa7f]],
  ["khmr", "เขมร", [0x1780, 0x17ff], [0x19e0, 0x19ff]],
  ["talu", "ไทลื้อ", [0x1980, 0x19df]],
  ["lisu", "ลีซู", [0xa4d0, 0xa4ff]],
  ["tibt", "ทิเบต", [0xf00, 0xfff]],
  ["mong", "มองโกเลีย", [0x1800, 0x18af]],
  ["bopo", "จู้อิน", [0x3100, 0x312f], [0x31a0, 0x31bf]],
  ["hang", "เกาหลี", [0x1100, 0x11ff], [0x3130, 0x318f], [0xac00, 0xd7ff]],
  ["nkoo", "เอ็นโก", [0x7c0, 0x7ff]],
  ["vaii", "ไว", [0xa500, 0xa63f]],
  ["brai", "เบรลล์", [0x2800, 0x28ff]],
] as const;
export type GroupId =
  "thai" | "hira" | "kata" | "kanji" | "wide" | "latin" | "num" | "greek" | "cyr" | "sym" | (typeof TONGUES)[number][0];
/** กลุ่มอักษรเรียงตามที่ขึ้นบนจอ ตัวที่ไม่เข้ากลุ่มไหนอยู่กลุ่มเครื่องหมาย */
type Group = { id: GroupId; label: string; has: (c: number) => boolean };
const SYMBOLS: Group = { id: "sym", label: "เครื่องหมาย", has: () => true };
export const GROUPS: Group[] = [
  { id: "thai", label: "ไทย", has: (c) => c >= 0xe00 && c <= 0xe7f && c !== 0xe3f },
  {
    id: "hira",
    label: "ฮิรางานะ",
    has: (c) => (c >= 0x3040 && c <= 0x309f) || (c >= 0x1b001 && c <= 0x1b11f) || c === 0x1f200,
  },
  {
    id: "kata",
    label: "คาตากานะ",
    has: (c) =>
      (c >= 0x30a0 && c <= 0x30ff) ||
      (c >= 0x31f0 && c <= 0x31ff) ||
      (c >= 0x32d0 && c <= 0x32fe) ||
      (c >= 0x3300 && c <= 0x3357) ||
      c === 0x1b000 ||
      (c >= 0xff66 && c <= 0xff9f),
  },
  {
    id: "kanji",
    label: "คันจิ",
    has: (c) =>
      (c >= 0x2e80 && c <= 0x2fdf) ||
      (c >= 0x3005 && c <= 0x3007) ||
      c === 0x303b ||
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
      c === 0xaa ||
      c === 0xba ||
      (c >= 0xc0 && c <= 0x2b8 && c !== 0xd7 && c !== 0xf7) ||
      (c >= 0x2e0 && c <= 0x2e4) ||
      (c >= 0x1d00 && c <= 0x1dbf) ||
      (c >= 0x1e00 && c <= 0x1eff) ||
      (c >= 0x2c60 && c <= 0x2c7f) ||
      c === 0x212a ||
      c === 0x212b ||
      c === 0x2132 ||
      c === 0x214e ||
      (c >= 0xa720 && c <= 0xa7ff) ||
      (c >= 0xab30 && c <= 0xab6f) ||
      (c >= 0xfb00 && c <= 0xfb06),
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
      (c >= 0x2460 && c <= 0x24ff) ||
      (c >= 0x1d7ce && c <= 0x1d7ff) ||
      (c >= 0x1fbf0 && c <= 0x1fbf9),
  },
  { id: "greek", label: "กรีก", has: (c) => (c >= 0x370 && c <= 0x3ff) || (c >= 0x1f00 && c <= 0x1fff) || c === 0x2126 },
  {
    id: "cyr",
    label: "ซีริลลิก",
    has: (c) =>
      (c >= 0x400 && c <= 0x52f) ||
      (c >= 0x1c80 && c <= 0x1c8f) ||
      (c >= 0x2de0 && c <= 0x2dff) ||
      (c >= 0xa640 && c <= 0xa69f),
  },
  ...TONGUES.map(([id, label, ...spans]) => ({
    id,
    label,
    has: (c: number) => spans.some(([a, z]) => c >= a && c <= z),
  })),
  { id: "wide", label: "เต็มความกว้าง", has: (c) => c >= 0xff00 && c <= 0xffef },
  SYMBOLS,
];
/** ลำดับในตาราง คันจิชุดที่ใช้จริง (4E00 ขึ้นไป) มาก่อนชุดขยายที่หายาก */
export const tableOrder = (a: number, b: number) => Number(rare(a)) - Number(rare(b)) || a - b;
const rare = (c: number) => (c >= 0x2e80 && c <= 0x2fdf) || (c >= 0x3400 && c <= 0x4dbf) || c >= 0xf900;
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
