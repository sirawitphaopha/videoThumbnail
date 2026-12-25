import { expect, test } from "vitest";
import { autoCast, flipCast, isIn, people } from "./cast";

/** ชื่อเก่ากับชื่อใหม่ของคนเดียวกันในเทสต่างกันแค่ตัวพิมพ์ */
const same = (n: string) => n.toLowerCase();

test("คนเดียวใส่ให้เอง หลายคนกับไม่มีใครรอเลือก", () => {
  expect(autoCast(["A"])).toEqual(["A"]);
  expect(autoCast(["A", "B"])).toEqual([]);
  expect(autoCast([])).toEqual([]);
});
test("คนเดียวหลายชื่อในรายชื่อเรื่องนับเป็นคนเดียว จึงใส่ให้เองได้", () => {
  expect(people(["Aoi", "", "AOI"], same)).toEqual(["Aoi"]);
  expect(autoCast(people(["Aoi", "AOI"], same))).toEqual(["Aoi"]);
});
test("กดชื่อสลับเข้าออก เทียบแบบคนเดียวกัน", () => {
  expect(flipCast(["Aoi"], "Mei", same)).toEqual(["Aoi", "Mei"]);
  expect(flipCast(["Aoi", "Mei"], "AOI", same)).toEqual(["Mei"]);
  expect(isIn(["Aoi"], "aoi", same)).toBe(true);
});
