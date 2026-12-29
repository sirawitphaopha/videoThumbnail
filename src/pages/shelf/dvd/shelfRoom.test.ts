/* ปกกับพลาสติกของกล่องต้องไม่สลับกัน (BUGS ข้อ 1399.3) */
import { expect, it } from "vitest";
import { depthRange } from "./shelfRoom";

/** ปกอยู่เหนือพลาสติกเท่านี้ในโมเดล case.glb เป็นเซนติเมตร */
const GAP = 0.006;
/** ระยะเล็กสุดที่การ์ดจอแยกออก ที่เก็บความลึก 24 บิต */
const step = (z: number, [near, far]: [number, number]) => (z * z * (far - near)) / (near * far * 2 ** 24);

it.each([100, 540, 1000, 1700])("กล้องห่าง %i cm ยังแยกปกออกจากพลาสติก", (z) => {
  expect(step(z, depthRange(z))).toBeLessThan(GAP / 4);
  expect(depthRange(z)[0]).toBeLessThan(z - 25 + 1e-9);
});
it("ช่วงเดิม 1 ถึง 2000 แยกไม่ออกที่หน้าต่าง 2K", () => {
  expect(step(540, [1, 2000])).toBeGreaterThan(GAP);
});
