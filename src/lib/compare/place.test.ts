/* วางภาพของหน้าเทียบเฟรมลงช่อง (แผน encode ชั้น 4.1) */
import * as fc from "fast-check";
import { expect, it } from "vitest";
import { gridOf, snapped, within } from "./place";

const PICTURE = { w: 1920, h: 1080 },
  dpr = fc.constantFrom(1, 1.25, 1.5, 1.75, 2);
const whole = (v: number) => expect(Math.abs(v - Math.round(v))).toBeLessThan(1e-6);

it("ช่องทุกช่องเท่ากัน อยู่ในห้อง และเริ่มที่จุดเต็มของจอ", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 4 }),
      fc.integer({ min: 500, max: 2600 }),
      fc.integer({ min: 300, max: 1400 }),
      dpr,
      (n, w, h, d) => {
        const cells = gridOf(n, { w, h }, PICTURE, d);
        expect(cells).toHaveLength(n);
        for (const c of cells) {
          expect([c.w, c.h]).toEqual([cells[0]!.w, cells[0]!.h]);
          expect(c.x + c.w).toBeLessThanOrEqual(w + 1e-6);
          expect(c.y + c.h).toBeLessThanOrEqual(h + 1e-6);
          whole(c.x * d);
          whole(c.y * d);
        }
      },
    ),
  );
});
it("สี่ไฟล์จอกว้างแบ่งสองคูณสอง สองไฟล์อยู่ข้างกัน ภาพแนวตั้งเรียงแถวเดียว", () => {
  const cols = (n: number, picture = PICTURE) =>
    new Set(gridOf(n, { w: 1080, h: 510 }, picture, 1).map((c) => c.x)).size;
  expect([cols(4), cols(2), cols(4, { w: 1080, h: 1920 })]).toEqual([2, 2, 4]);
});
it("มุมภาพอยู่บนจุดเต็มของจอ ไม่ว่าช่องเริ่มตรงไหน", async () => {
  const spot = fc.double({ min: -3000, max: 3000, noNaN: true });
  await fc.assert(
    fc.property(spot, spot, fc.integer({ min: 0, max: 4000 }), dpr, (x, y, at, d) => {
      const corner = { x: at / 4, y: at / 8 },
        box = snapped({ x, y, w: 10, h: 10 }, corner, d);
      whole((corner.x + box.x) * d);
      whole((corner.y + box.y) * d);
      expect(Math.abs(box.x - x)).toBeLessThanOrEqual(0.5 / d + 1e-9);
    }),
  );
});
it("ภาพเตี้ยกว่าอยู่กลาง ระยะเป็นเลขเต็มแม้ต่างกันเป็นเลขคี่", () => {
  expect(within({ w: 1920, h: 800 }, PICTURE)).toEqual({ x: 0, y: 140 });
  expect(within({ w: 1920, h: 803 }, PICTURE)).toEqual({ x: 0, y: 138 });
});
