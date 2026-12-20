import { expect, test } from "vitest";
import { fitsSlot, roomOf, slotRatio, snugRoom } from "./cropCalc";

const big = roomOf(2560, 1392);
const total = (r: { left: number; right: number }) => r.left + r.right;
const jacket = { width: 2184, height: 1468 };
const wide = 273 * (2184 / 1468);

test("ปกกางแนวนอน ช่องภาพแคบพอดีรูป หน้าต่างกว้างเท่าเดิม (BUGS ข้อ 881)", () => {
  const r = snugRoom(big, jacket, wide, 273);
  expect(total(r)).toBe(total(big));
  expect(r.left).toBeLessThan(big.left);
  expect(r.left - wide * r.scale).toBeCloseTo(20, 0);
  expect(r.stageH - 273 * r.scale).toBeCloseTo(20, 0);
});

test("หมุนแล้วช่องภาพกับฝั่งขวากว้างเท่าเดิม รูปย่อให้อยู่ในช่องครบ (BUGS ข้อ 886)", () => {
  const flat = snugRoom(big, jacket, wide, 273),
    turned = snugRoom(big, jacket, 273 * (1468 / 2184), 273);
  expect([turned.left, turned.right, turned.stageH]).toEqual([flat.left, flat.right, flat.stageH]);
  expect(273 * turned.scale).toBeLessThanOrEqual(turned.stageH - 19);
});

test("รูปแนวตั้งที่หมุนเป็นแนวนอน ไม่ล้นช่อง", () => {
  const r = snugRoom(big, { width: 1000, height: 1500 }, 273 * 1.5, 273);
  expect(r.left).toBe(720);
  expect(273 * 1.5 * r.scale).toBeLessThanOrEqual(r.left - 19);
});

test("รูปกว้างมากไม่ล้นช่องเดิม", () => {
  const r = snugRoom(big, { width: 5000, height: 1200 }, 500, 120);
  expect(r.left).toBe(big.left);
  expect(500 * r.scale).toBeLessThanOrEqual(r.left - 19);
});

test("จอเล็กไม่เปลี่ยน", () => {
  const small = roomOf(1024, 700);
  expect(snugRoom(small, jacket, 400, 273)).toEqual(small);
});

test("สัดส่วนช่องปกตามคลัง หนังผู้ใหญ่ 0.705 กับ 1.487 หนังปกติ 2 : 3 กับ 16 : 9 (BUGS ข้อ 889)", () => {
  expect(slotRatio(true, false)).toBe(0.705);
  expect(slotRatio(true, true)).toBeCloseTo(1.487, 3);
  expect(slotRatio(false, false)).toBeCloseTo(2 / 3, 6);
  expect(slotRatio(undefined, true)).toBeCloseTo(16 / 9, 6);
});

test("กรอบที่ปัดเป็นจุดภาพแล้วยังนับว่าพอดีช่อง ครอปเองนับว่าไม่พอดี", () => {
  expect(fitsSlot(1035 / 1468, 0.705)).toBe(true);
  expect(fitsSlot(2 / 3, 0.705)).toBe(false);
});
