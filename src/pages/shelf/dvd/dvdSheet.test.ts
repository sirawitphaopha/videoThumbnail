/* ความละเอียดของรูปสันตอนบันทึกชั้น (BUGS ข้อ 1399) */
import { expect, it } from "vitest";
import { CELL, sharpFor } from "./dvdSheet";

it("เก็บสันละเอียดเท่าที่รูปใช้ ไม่ต่ำกว่าบนจอ ไม่เกินของจริง", () => {
  expect(sharpFor(200, 941)).toBe(0.5);
  expect(sharpFor(CELL.h * 0.7, 941)).toBeCloseTo(0.7);
  expect(sharpFor(5000, 60)).toBe(1);
});
it("เรื่องเยอะเกินรูปเดียว ลดเหลือเท่าบนจอ", () => {
  expect(sharpFor(CELL.h, 1500)).toBe(1);
  expect(sharpFor(CELL.h, 3000)).toBe(0.5);
});
