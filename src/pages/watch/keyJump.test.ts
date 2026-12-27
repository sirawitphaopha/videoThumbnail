/* ไปคีย์เฟรมข้างเคียง (BUGS ข้อ 1258) */
import { expect, it } from "vitest";
import { keyFrom } from "./keyJump";

const keys = [0, 100, 250, 400];

it("ไปคีย์เฟรมถัดไปและก่อนหน้าจากเฟรมกลางทาง", () => {
  expect(keyFrom(keys, 120, 1)).toBe(250);
  expect(keyFrom(keys, 120, -1)).toBe(100);
});

it("อยู่บนคีย์เฟรมพอดี ไม่ค้างที่เดิม", () => {
  expect(keyFrom(keys, 250, 1)).toBe(400);
  expect(keyFrom(keys, 250, -1)).toBe(100);
});

it("หนังเล่นอยู่เพิ่งเลยคีย์เฟรมไปนิดเดียว ถอยไปตัวก่อนหน้า", () => {
  expect(keyFrom(keys, 262, -1, 15)).toBe(100);
  expect(keyFrom(keys, 270, -1, 15)).toBe(250);
});

it("สุดต้นหรือสุดท้ายเรื่อง หรือไม่มีคีย์เฟรม ไม่ไปไหน", () => {
  expect(keyFrom(keys, 0, -1)).toBeNull();
  expect(keyFrom(keys, 400, 1)).toBeNull();
  expect(keyFrom([], 50, 1)).toBeNull();
});
