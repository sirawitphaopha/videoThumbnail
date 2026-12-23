/* เลือกฉากมืดกับสว่างจากความสว่างที่วัดได้ (BUGS ข้อ 1074) */
import { expect, it, vi } from "vitest";

vi.mock("../../../lib/api", () => ({ grabApi: {} }));
const { jumpTo, pickSpots } = await import("./scenes");
const spots = [2, 40, 90, 200, 15, 220, 60, 30].map((light, i) => ({ t: i * 10, light }));

it("มืดสุดกับสว่างสุดเรียงตามเวลา จอดำไม่นับ", () => {
  expect(pickSpots(spots, "dark", [0, 100])).toEqual([40, 70]);
  expect(pickSpots(spots, "bright", [0, 100])).toEqual([30, 50]);
  expect(pickSpots(spots, "bright", [0, 45])).toEqual([30]);
});
it("ฉากถัดไปเดินหน้าแล้ววนกลับ อยู่ในช่วงที่ตัดเสมอ", async () => {
  const first = await jumpTo("next", "", 0, [100, 148]);
  expect(first).toBe(101);
  expect(await jumpTo("next", "", first, [100, 148])).toBe(103);
  expect(await jumpTo("next", "", 147.5, [100, 148])).toBe(101);
});
