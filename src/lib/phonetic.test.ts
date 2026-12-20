import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { soundKey, soundMatch } from "./phonetic";

/** ชื่อโรมันแบบญี่ปุ่น สองคำ */
const syl = fc.constantFrom(
  "a",
  "i",
  "u",
  "ka",
  "ki",
  "shi",
  "chi",
  "tsu",
  "fu",
  "ji",
  "na",
  "mi",
  "yo",
  "ra",
  "ri",
  "to",
  "ho",
  "sho",
  "ryu",
  "n",
);
const word = fc.array(syl, { minLength: 2, maxLength: 4 }).map((x) => x.join(""));
const name = fc.tuple(word, word).map((x) => x.join(" "));

describe("ค้นชื่อแบบมองเสียง", () => {
  test("ชื่อเต็มเจอตัวเองเสมอ และไม่สนลำดับชื่อกับนามสกุล", async () => {
    await fc.assert(
      fc.property(name, (n) => {
        expect(soundMatch(n, n)).toBe(2);
        expect(soundMatch(n.split(" ").reverse().join(" "), n)).toBe(2);
      }),
    );
  });

  test("ตัวใหญ่เล็ก ขีดเสียงยาว และช่องว่างเกิน ไม่เปลี่ยนเสียง", async () => {
    await fc.assert(fc.property(name, (n) => soundKey(`  ${n.toUpperCase().replaceAll("O", "Ō")}  `) === soundKey(n)));
  });

  test("เขียนสองระบบ ได้เสียงเดียวกัน", () => {
    const same: [string, string][] = [
      ["Shizuka", "Sizuka"],
      ["Chiaki", "Tiaki"],
      ["Satoh", "Satou"],
      ["Namba", "Nanba"],
    ];
    for (const [a, b] of same) expect(soundKey(a)).toBe(soundKey(b));
    expect(soundKey("Koharu")).not.toBe(soundKey("Koaru"));
  });

  test("คำค้นที่ไม่ใช่อักษรโรมัน คืน 0 ให้ตัวค้นเดิมจัดการ", () => {
    for (const q of ["", "   ", "三上", "123", "ก"]) expect(soundMatch(q, "Mikami Yua")).toBe(0);
  });
});
