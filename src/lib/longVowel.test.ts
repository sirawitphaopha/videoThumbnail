/* ตัวตัดเสียงยาวของชื่อโรมัน ชุดตัวอย่างเดียวกับฝั่ง Rust (BUGS ข้อ 1424.3) */
import { expect, it } from "vitest";
import cases from "./longVowelCases.json";
import { shortLong } from "./longVowel";

it.each(cases)("%s (%s) เป็น %s ตัดซ้ำได้เท่าเดิม", (roman = "", kanji = "", want = "") => {
  expect(shortLong(roman, kanji)).toBe(want);
  expect(shortLong(want, kanji)).toBe(want);
});
