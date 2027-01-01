import { expect, test } from "vitest";
import type { OcrLine } from "../api";
import { brokenOf, checkSay } from "./broken";

const row = (...broken: [string, string][]) => ({ line: { broken } as OcrLine });

test("ตัวช่วยที่ล้มทุกภาพรวมเป็นแถวเดียว บอกจำนวนภาพ", () => {
  const rows = [row(["Tesseract", "ไม่มีชุดภาษา tha"]), row(["Tesseract", "อย่างอื่น"]), row(), { line: null }];
  expect(brokenOf(rows)).toEqual([{ name: "Tesseract", why: "ไม่มีชุดภาษา tha", n: 2 }]);
});

test("ตัวช่วยใช้ไม่ได้ ไม่บอกว่าไม่มีภาพที่ควรตรวจ", () => {
  expect(checkSay(0, [])).toBe("ไม่มีภาพที่ควรตรวจ");
  expect(checkSay(0, [{ name: "Tesseract", why: "", n: 2 }])).not.toContain("ไม่มีภาพที่ควรตรวจ");
  expect(checkSay(3, [])).toBe("มี 3 ภาพที่ควรตรวจ");
});

test("ผลที่เก็บไว้จากรุ่นก่อนไม่มีช่องนี้ อ่านได้ปกติ", () => {
  expect(brokenOf([{ line: {} as OcrLine }])).toEqual([]);
});
