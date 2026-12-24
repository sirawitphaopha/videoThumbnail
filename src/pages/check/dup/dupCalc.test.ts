import { expect, test } from "vitest";
import type { Movie } from "../../../lib/api";
import { better, couples, dims, leftText } from "./dupCalc";

const GB = 1024 ** 3;
const film = (id: string, size: number, video: string) => ({ id, size: size * GB, video }) as Movie;
const [big, small, odd] = [
  film("a", 8, "1920 × 1080 AVC"),
  film("b", 2, "1280 × 720 HEVC"),
  film("c", 30, "3840 × 2160 HEVC"),
];

test("อ่านความละเอียดจากข้อความของคลัง", () => {
  expect(dims(big)).toEqual([1920, 1080]);
  expect(dims({ video: null } as unknown as Movie)).toBeNull();
});

test("คู่ที่ได้ที่คืนมากขึ้นก่อน คู่ที่ไฟล์หายไปแล้วไม่ขึ้น", () => {
  const pair = (a: string, b: string) => ({
    ids: [a, b] as [string, string],
    at: [1, 1] as [number, number],
    apart: false,
  });
  const all = couples([pair("a", "b"), pair("a", "c"), pair("a", "gone")], [big, small, odd]);
  expect(all.map((c) => c.key)).toEqual(["a|c", "a|b"]);
});

test("บอกเฉพาะข้อที่มากกว่า เป็นตัวเลข", () => {
  expect(better(big, small)).toEqual({ sharp: "ละเอียดกว่า", big: "ใหญ่กว่า 6.00 GB" });
  expect(better(small, big)).toEqual({ sharp: null, big: null });
  expect(better(big, big)).toEqual({ sharp: null, big: null });
});

test("เวลาที่เหลืออ่านเป็นคำ", () => {
  expect(leftText(null)).toBe("");
  expect(leftText(20)).toBe("เหลือไม่ถึงนาที");
  expect(leftText(600)).toBe("เหลือราว 10 นาที");
  expect(leftText(3 * 3600)).toBe("เหลือราว 3 ชั่วโมง");
});
