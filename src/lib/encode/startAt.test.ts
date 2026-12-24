import { describe, expect, test } from "vitest";
import { clock, leftText, nextTime } from "./startAt";

const now = new Date(2026, 11, 24, 20, 30, 15);
describe("เวลาเริ่มคิว", () => {
  test("ยังไม่ถึงคือวันนี้ ผ่านแล้วคือพรุ่งนี้", () => {
    expect(nextTime(23, 5, now)).toEqual({ at: new Date(2026, 11, 24, 23, 5).getTime(), tomorrow: false });
    expect(nextTime(2, 0, now)).toEqual({ at: new Date(2026, 11, 25, 2, 0).getTime(), tomorrow: true });
    // นาทีเดียวกันแต่เลยวินาทีไปแล้ว
    expect(nextTime(20, 30, now)?.tomorrow).toBe(true);
  });
  test("ข้ามสิ้นปีได้", () => {
    expect(nextTime(1, 0, new Date(2026, 11, 31, 22, 0))?.at).toBe(new Date(2027, 0, 1, 1, 0).getTime());
  });
  test("เลขที่ไม่ใช่เวลาไม่รับ", () => {
    for (const [h, m] of [
      [24, 0],
      [-1, 0],
      [1, 60],
      [Number.NaN, 0],
      [1.5, 0],
    ] as const)
      expect(nextTime(h, m, now)).toBeNull();
  });
  test("ข้อความที่เหลือ", () => {
    expect(leftText(1)).toBe("1 นาที");
    expect(leftText(3 * 3_600_000)).toBe("3 ชั่วโมง");
    expect(leftText(5_400_001)).toBe("1 ชั่วโมง 31 นาที");
    expect(clock(new Date(2026, 0, 1, 4, 7).getTime())).toBe("04:07");
  });
});
