import { expect, test } from "vitest";
import { POSES } from "../scene/adultTags";
import { GUIDE } from "./poseGuide";

test("ตัวช่วยไปถึงทุกท่าในรายการ ท่าละทางเดียว ไม่มีชื่อที่ไม่รู้จัก", () => {
  const got = GUIDE.flatMap((g) => g.look.map((l) => l.pose));
  expect([...got].sort()).toEqual(POSES.map((p) => p.name).sort());
});
test("คำถามไม่ซ้ำ ทุกข้อมีคำตอบ", () => {
  expect(new Set(GUIDE.map((g) => g.how)).size).toBe(GUIDE.length);
  expect(GUIDE.every((g) => g.look.length && g.look.every((l) => l.see))).toBe(true);
});
