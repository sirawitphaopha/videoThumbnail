/* ตัวดูของทับภาพหนังแบบแบ่งรอบ (BUGS ข้อ 1259) */
import { expect, it, vi } from "vitest";
import { coverScan, gridOf } from "./coverScan";

const big = gridOf(200, 34, 2344, 1268);

it("จอใหญ่มีจุดเกินสี่ร้อย จุดแรกกับจุดสุดท้ายอยู่มุมกรอบ", () => {
  expect(big.length).toBeGreaterThan(400);
  expect(big[0]).toEqual([202, 36]);
  expect(big.at(-1)).toEqual([2542, 1300]);
});

it("รอบแรกดูครบ รอบต่อไปดูทีละส่วน", () => {
  const s = coverScan(),
    hit = vi.fn(() => false);
  s.look(big, hit);
  expect(hit).toHaveBeenCalledTimes(big.length);
  hit.mockClear();
  s.look(big, hit);
  expect(hit).toHaveBeenCalledTimes(32);
});

it("ของที่ทับเล็กเท่าจุดเดียว เจอภายในหนึ่งรอบของจุดทั้งหมด", () => {
  const s = coverScan();
  s.look(big, () => false);
  let n = 0;
  while (!s.look(big, (p) => p === big[300])) n++;
  expect(n).toBeLessThanOrEqual(Math.ceil(big.length / 32));
});

it("มีของใหม่ในหน้า เจอทันที และของปิดแล้วรู้ทันที", () => {
  const s = coverScan();
  s.look(big, () => false);
  s.refresh();
  expect(s.look(big, (p) => p === big.at(-1))).toBe(true);
  expect(s.look(big, () => false)).toBe(false);
});
