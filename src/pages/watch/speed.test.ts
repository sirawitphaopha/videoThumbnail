/* ปุ่มเร่งความเร็วแบบ MPC-HC (BUGS ข้อ 1263) */
import { expect, it } from "vitest";
import { stepSpeed } from "./speed";

it("กดแต่ละครั้งเร็วขึ้นหรือช้าลงหนึ่งเท่าตัว", () => {
  expect([1, 2, 4].map((v) => stepSpeed(v, 1))).toEqual([2, 4, 8]);
  expect([2, 1, 0.5].map((v) => stepSpeed(v, -1))).toEqual([1, 0.5, 0.25]);
  expect(stepSpeed(1.5, 1)).toBe(3);
});

it("สุดทางแล้วไม่เลย", () => {
  expect(stepSpeed(16, 1)).toBe(16);
  expect(stepSpeed(0.25, -1)).toBe(0.25);
});
