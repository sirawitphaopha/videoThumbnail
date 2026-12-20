import { expect, test } from "vitest";
import { between } from "./useFrameGlide";

const whole = { left: 0, right: 2184, top: 0, bottom: 1468 };
const front = { left: 1149, right: 2184, top: 0, bottom: 1468 };

test("เลื่อนกรอบเริ่มที่ต้นทาง จบตรงปลายทางเป๊ะ (BUGS ข้อ 879.8)", () => {
  expect(between(whole, front, 0)).toEqual(whole);
  expect(between(whole, front, 1)).toEqual(front);
});

test("เส้นซ้ายเดินทางเดียวไม่ย้อน ขอบที่ไม่เปลี่ยนอยู่กับที่ เป็นจุดภาพเต็มทุกเฟรม", () => {
  let last = -1;
  for (let i = 0; i <= 45; i++) {
    const f = between(whole, front, i / 45);
    expect(f.left).toBeGreaterThanOrEqual(last);
    expect(Number.isInteger(f.left)).toBe(true);
    expect([f.right, f.top, f.bottom]).toEqual([2184, 0, 1468]);
    last = f.left;
  }
});
