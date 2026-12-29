/* กล่องเกิดทีละใบตอนเปิดชั้น (BUGS ข้อ 1401.1) */
import { expect, it } from "vitest";
import { Rise, rise } from "./shelfRise";

it("สูงจากศูนย์ถึงเต็ม เลยได้ไม่เกินห้าเปอร์เซ็นต์ ไม่ติดลบ", () => {
  const all = Array.from({ length: 101 }, (_, i) => rise(i / 100));
  expect([all[0], all[100]]).toEqual([0, 1]);
  expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...all)).toBeLessThan(1.05);
  expect(Math.max(...all)).toBeGreaterThan(1);
});
it("เกิดเรียงตามชั้น ใบที่รูปยังไม่มาไม่ขึ้น ใบนอกจออยู่ครบทันที ครบทั้งจอในเวลาจำกัด", () => {
  const r = new Rise(),
    seen = Array.from({ length: 900 }, (_, i) => i);
  expect(r.add([...seen, 5000], (c) => c < 5000, 900)).toBe(true);
  expect(r.tall(5000)).toBe(1);
  expect(r.tall(7000)).toBe(0);
  r.step(0.4);
  expect(r.tall(10)).toBe(1);
  expect(r.tall(890)).toBe(0);
  let sec = 0.4;
  while (r.step(0.016)) sec += 0.016;
  expect(seen.every((c) => r.tall(c) === 1)).toBe(true);
  expect(sec).toBeLessThan(1.6);
  // มาซ้ำไม่เล่นท่าอีก
  expect(r.add(seen, () => true, 900)).toBe(false);
});
