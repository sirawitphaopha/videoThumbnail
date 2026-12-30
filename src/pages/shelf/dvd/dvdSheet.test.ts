/* ความละเอียดของรูปสันตอนบันทึกชั้น (BUGS ข้อ 1399) */
import { expect, it } from "vitest";
import { CELL, sharpFor, SpineSheet } from "./dvdSheet";

it("เก็บสันละเอียดเท่าที่รูปใช้ ไม่ต่ำกว่าบนจอ ไม่เกินของจริง", () => {
  expect(sharpFor(200, 941)).toBe(0.5);
  expect(sharpFor(CELL.h * 0.7, 941)).toBeCloseTo(0.7);
  expect(sharpFor(5000, 60)).toBe(1);
});
it("เรื่องเยอะเกินรูปเดียว ลดเหลือเท่าบนจอ", () => {
  expect(sharpFor(CELL.h, 1500)).toBe(1);
  expect(sharpFor(CELL.h, 3000)).toBe(0.5);
});

/* เก็บเฉพาะแถวใกล้จอ (BUGS ข้อ 1434.1) */
it("เลื่อนไปไกล เรื่องที่ไม่ได้ใช้นานสุดคืนช่องให้เรื่องใหม่ เรื่องที่ยังเห็นอยู่ไม่ย้าย", () => {
  const s = new SpineSheet(4);
  expect(s.claim(["a", "b", "c", "d"])).toEqual([0, 1, 2, 3]);
  expect(s.claim(["b", "c", "d"])).toEqual([]);
  // a ไม่ได้ใช้นานสุด
  expect(s.claim(["c", "d", "e"])).toEqual([0]);
  expect(["a", "b", "c", "d", "e"].map((x) => s.cellOf(x))).toEqual([-1, 1, 2, 3, 0]);
  expect(s.shows("e")).toBe(false);
});
it("ขอเกินจำนวนช่อง ที่มาก่อนได้ก่อน ไม่แย่งกันเอง", () => {
  const s = new SpineSheet(2);
  expect(s.claim(["a", "b", "c"])).toEqual([0, 1]);
  expect(s.cellOf("c")).toBe(-1);
});
