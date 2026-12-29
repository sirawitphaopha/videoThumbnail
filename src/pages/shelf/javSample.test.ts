// แยกตัวอย่างหนังจากความยาวไฟล์ (BUGS ข้อ 1397.6)
import { expect, it } from "vitest";
import { isSample } from "./javSample";

it("ความยาวจริงของคลิปตัวอย่างกับหนังสั้นสุดในคลัง", () => {
  expect([77.5, 175.3, 388.1].map((duration) => isSample({ duration }))).toEqual([true, true, true]);
  expect([1956, 7200].map((duration) => isSample({ duration }))).toEqual([false, false]);
});
it("ยังไม่รู้ความยาว ไม่เหมาว่าเป็นตัวอย่าง", () => {
  expect(isSample({ duration: null })).toBe(false);
  expect(isSample({ duration: 0 })).toBe(false);
});
