/* ชื่อญี่ปุ่นบนปุ่มนักแสดง ข้อมูลหนังก่อน แล้วประวัติ (BUGS ข้อ 909) */
import { expect, it } from "vitest";
import type { Actress, ActressProfile } from "./api";
import { japaneseName } from "./japaneseName";

const who = (kanji: string) => ({ name: "Tanaka Hana", romaji: "Tanaka Hana", kanji, aliases: [] }) as Actress;
const saved = { "Tanaka Hana": { kanji: " 田中花 " } as ActressProfile };

it("ข้อมูลหนังมีชื่อญี่ปุ่น ใช้ของข้อมูลหนัง", () => {
  expect(japaneseName(who("田中はな"), saved)).toBe("田中はな");
});

it("ข้อมูลหนังไม่มี ใช้ชื่อจากประวัติของคนเดียวกัน", () => {
  expect(japaneseName(who(""), saved)).toBe("田中花");
});

it("ไม่มีทั้งสองที่ หรือประวัติเป็นของคนอื่น ได้ค่าว่าง", () => {
  expect(japaneseName(who(""), {})).toBe("");
  expect(japaneseName(who(""), { "Sato Hana": { kanji: "佐藤花" } as ActressProfile })).toBe("");
});

it("ชื่อในคลังเป็นชื่อเก่า ใช้ชื่อญี่ปุ่นของชื่อนั้น", () => {
  const aliasNotes = [{ name: "田中花", kana: "", roman: "Tanaka Hana", note: "" }];
  const now = { "Tanaka Hana": { kanji: "佐藤花", roman: "Sato Hana", aliasNotes } as unknown as ActressProfile };
  expect(japaneseName(who(""), now)).toBe("田中花");
});
