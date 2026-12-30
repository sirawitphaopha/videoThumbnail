/* หมายเหตุว่าชื่อนักแสดงยังตรวจไม่ได้ (BUGS ข้อ 1436.2) */
import { expect, it } from "vitest";
import type { Actress, ActressProfile } from "./api";
import { nameGap } from "./nameGap";

const act = (romaji: string, kanji = "", kana = ""): Actress => ({ name: romaji, romaji, kanji, kana, aliases: [] });
const prof = (kanji: string, kana: string, roman: string) =>
  ({ kanji, kana, roman, aliasNotes: [] }) as unknown as ActressProfile;

it("ไม่มีชื่อญี่ปุ่นทั้งในข้อมูลหนังและประวัติ", () => {
  expect(nameGap("Shiken Hana", [act("Shiken Hana")], {})).toBe("kanji");
  expect(nameGap("Shiken Hana", [], {})).toBe("kanji");
});

it("มีคันจิแต่ไม่มีคำอ่าน", () => expect(nameGap("Shiken Hana", [act("Shiken Hana", "試験花")], {})).toBe("kana"));

it("มีคำอ่านจากเรื่องไหนก็ได้ หรือจากประวัติใต้ชื่อเดียวกันหรือคันจิเดียวกัน ถือว่าครบ", () => {
  const bare = act("Shiken Hana", "試験花");
  expect(nameGap("Shiken Hana", [bare, act("Shiken Hana", "試験花", "しけんはな")], {})).toBe("");
  expect(
    nameGap("Shiken Hana", [act("Shiken Hana")], { "Shiken Hana": prof("試験花", "しけんはな", "Shiken Hana") }),
  ).toBe("");
  expect(nameGap("Shiken Hana", [bare], { "Hana Shiken": prof("試験花", "しけんはな", "Shiken Hana") })).toBe("");
});

it("ชื่อคานะล้วนกับชื่อในวงการตัวอังกฤษ ไม่ต้องมีคำอ่าน", () => {
  expect(nameGap("Shiken", [act("Shiken", "しけん")], {})).toBe("");
  expect(nameGap("SHIKEN", [act("SHIKEN", "SHIKEN")], {})).toBe("");
});
