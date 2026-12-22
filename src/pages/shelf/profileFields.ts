/* ช่องประวัตินักแสดงที่เลือกบันทึกได้ ชื่อช่อง ข้อความที่แสดง และตัวรวมช่องที่ติ๊กเข้ากับค่าเดิม
   ใช้ร่วมกันสามที่ หน้าต่างตรวจทีละคน หน้าต่างดึงหลายคน แผงนักแสดง · แยกจาก JavProfileReview.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { actressIs } from "../../lib/actressAlias";
import { ageOf, fmtActive, fmtBirth } from "../../lib/actressProfiles";
import type { ActressProfile, JavMeta } from "../../lib/api";
import { bloodLabel, periodLabel, periodsOf, zodiacLabel, zodiacOf } from "../../lib/zodiac";

// ไม่เอาแท็ก (BUGS ข้อ 584.133.2) · สัดส่วนติ๊กทีเดียวครบสามค่า ข้อมูลอก เอว สะโพก เก็บแยกกันให้กรองได้ (ข้อ 584.135 พี่กัน "เอาติ๊กทีเดียวได้หมด เเต่ข้อมูลอ่ะ เเยกกัน")
// ชื่อเล่น ราศี ช่วงที่เล่นทุกช่วง วันเดบิวต์ ชื่ออื่นพร้อมป้าย เพิ่มตามข้อ 584.185 · ไม่เอางานอดิเรกกับลิงก์
export type Key =
  | "nick"
  | "birth"
  | "zodiac"
  | "height"
  | "size"
  | "cup"
  | "blood"
  | "hometown"
  | "agency"
  | "active"
  | "debut"
  | "aliases";
export const KEYS: Key[] = [
  "nick",
  "birth",
  "zodiac",
  "height",
  "size",
  "cup",
  "blood",
  "hometown",
  "agency",
  "active",
  "debut",
  "aliases",
];
export const LABEL: Record<Key, string> = {
  nick: "ชื่อเล่น",
  birth: "วันเกิด",
  zodiac: "ราศี",
  height: "ส่วนสูง",
  size: "สัดส่วน",
  cup: "คัพ",
  blood: "กรุ๊ปเลือด",
  hometown: "บ้านเกิด",
  agency: "สังกัด",
  active: "ช่วงที่เล่น",
  debut: "เดบิวต์",
  aliases: "ชื่ออื่น",
};

export function show(p: ActressProfile, k: Key): string {
  switch (k) {
    case "birth": {
      const a = ageOf(p.birth);
      return p.birth ? `${fmtBirth(p.birth)}${a != null ? ` (อายุ ${a} ปี)` : ""}` : "";
    }
    case "height":
      return p.height ? `${p.height} ซม.` : "";
    case "size":
      return p.bust || p.waist || p.hip ? `อก ${p.bust || "-"} เอว ${p.waist || "-"} สะโพก ${p.hip || "-"}` : "";
    case "blood":
      return bloodLabel(p.blood);
    case "nick":
      return (p.nicknames ?? []).join(", ");
    case "zodiac": {
      const z = zodiacOf(p);
      return p.zodiac && z ? zodiacLabel(z) : "";
    }
    case "active":
      return periodLabel(periodsOf(p));
    case "debut":
      return [p.debutDate ? fmtBirth(p.debutDate) : "", p.debut.replace(/（[^（]*）\s*$/, "")]
        .filter(Boolean)
        .join("  ");
    case "aliases":
      return p.aliasNotes?.length
        ? p.aliasNotes
            .map((a) => `${a.name}${a.roman ? ` (${a.roman})` : ""}${a.note ? ` [${a.note}]` : ""}`)
            .join(", ")
        : (p.aliases ?? []).join(", ");
    default:
      return String(p[k] ?? "");
  }
}

/** ชื่อโรมันของชื่ออื่นทุกชื่อ ใช้ตรวจว่าชื่อในคลังเป็นชื่อเก่าของคนนี้ไหม (BUGS ข้อ 584.185) */
export function aliasRomans(p: ActressProfile): string[] {
  const fromNotes = (p.aliasNotes ?? []).map((a) => a.roman);
  const fromLines = (p.aliases ?? []).map((a) => /\(([^()]+)\)\s*$/.exec(a)?.[1] ?? "");
  return [...fromNotes, ...fromLines].filter(Boolean);
}

/** ช่องที่ติ๊กเอาจากที่อ่านใหม่ ช่องที่ไม่ติ๊กใช้ค่าเดิม · หน้าต่างดึงรวมใช้ด้วย (BUGS ข้อ 584.234.2) */
export function mergePicked(old: ActressProfile | undefined, got: ActressProfile, on: Set<Key>): ActressProfile {
  const base: ActressProfile = old ?? {
    ...got,
    birth: "",
    height: 0,
    bust: 0,
    waist: 0,
    hip: 0,
    cup: "",
    blood: "",
    hometown: "",
    agency: "",
    active: "",
    debut: "",
    tags: [],
    aliases: [],
  };
  const out: ActressProfile = {
    ...base,
    kanji: got.kanji,
    kana: got.kana,
    roman: got.roman,
    url: got.url,
    photo: got.photo,
    at: got.at,
  };
  if (on.has("nick")) out.nicknames = got.nicknames;
  if (on.has("birth")) out.birth = got.birth;
  if (on.has("zodiac")) out.zodiac = got.zodiac;
  if (on.has("height")) out.height = got.height;
  if (on.has("size")) {
    out.bust = got.bust;
    out.waist = got.waist;
    out.hip = got.hip;
  }
  if (on.has("cup")) out.cup = got.cup;
  if (on.has("blood")) out.blood = got.blood;
  if (on.has("hometown")) out.hometown = got.hometown;
  if (on.has("agency")) out.agency = got.agency;
  if (on.has("active")) {
    out.active = fmtActive(got.active);
    out.periods = got.periods;
  }
  if (on.has("debut")) {
    out.debut = got.debut;
    out.debutDate = got.debutDate;
  }
  if (on.has("aliases")) {
    out.aliases = got.aliases;
    out.aliasNotes = got.aliasNotes;
  }
  return out;
}

/** ชื่อทุกชื่อของคนนี้ ชื่อญี่ปุ่นก่อน (ค้นแม่นกว่า) แล้วชื่อโรมัน */
export function namesOf(name: string, javMap: Record<string, JavMeta>): string[] {
  const kanji: string[] = [],
    roman: string[] = [];
  for (const m of Object.values(javMap))
    for (const a of m.actresses ?? []) {
      if (!actressIs(a, name)) continue;
      const k = a.kanji?.trim(),
        r = (a.romaji || a.name || "").trim();
      if (k && !kanji.includes(k)) kanji.push(k);
      if (r && !roman.includes(r)) roman.push(r);
    }
  return [...kanji, ...roman, name].filter((x, i, all) => all.indexOf(x) === i);
}

/** ชื่อเก่าของคนนี้ (ชื่อในวงเล็บที่เว็บเขียน กับชื่ออื่นของ JavLibrary) ไว้ค้นต่อเมื่อชื่อหลักไม่เจอ · ชื่อญี่ปุ่นก่อน ไม่เกินสามชื่อ (BUGS ข้อ 985.1) */
export function oldNamesOf(name: string, javMap: Record<string, JavMeta>, want: string): string[] {
  const all = Object.values(javMap)
    .flatMap((m) => m.actresses ?? [])
    .filter((a) => a.aliases?.length && actressIs(a, name))
    .flatMap((a) => a.aliases.map((x) => x.trim()));
  const latin = (s: string) => /^\p{ASCII}+$/u.test(s);
  return [...new Set([...all.filter((x) => !latin(x)), ...all.filter(latin)])]
    .filter((x) => x && x !== want && x !== name)
    .slice(0, 3);
}
