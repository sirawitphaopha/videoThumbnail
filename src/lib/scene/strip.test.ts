/* เส้นเวลาซูมได้และแถบฉาก (แผน encode ชั้น 2.1 2.2) */
import * as fc from "fast-check";
import { expect, it } from "vitest";
import { BAR_MIN, barsOf } from "./bars";
import {
  NEAREST,
  SNAP_PX,
  around,
  cellsOf,
  inside,
  moveEdge,
  slideOf,
  snapOf,
  spanAt,
  zoomAt,
  type Frames,
} from "./strip";

const MOVIE = 172_800, // สองชั่วโมงที่ 24 เฟรม
  view = fc
    .tuple(fc.integer({ min: 0, max: MOVIE - NEAREST }), fc.integer({ min: NEAREST, max: MOVIE }))
    .map(([a, span]): Frames => inside({ a, b: a + span }, MOVIE));

it("ซูมแล้วเฟรมใต้เมาส์อยู่ที่เดิมบนจอ เว้นตอนชนขอบเรื่อง", async () => {
  await fc.assert(
    fc.property(
      view,
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0.2, max: 5, noNaN: true }),
      (v, at, k) => {
        const frame = v.a + at * (v.b - v.a),
          z = zoomAt(v, frame, k, MOVIE);
        expect(z.a).toBeGreaterThanOrEqual(0);
        expect(z.b).toBeLessThanOrEqual(MOVIE + 1e-6);
        expect(z.b - z.a).toBeGreaterThanOrEqual(NEAREST - 1e-6);
        if (z.a > 0 && z.b < MOVIE) expect((frame - z.a) / (z.b - z.a)).toBeCloseTo(at, 5);
      },
    ),
  );
});

it("แถบซูมไปกลับได้ค่าเดิม ปลายซ้ายเห็นทั้งเรื่อง ปลายขวาเห็นทีละเฟรม", async () => {
  expect(slideOf({ a: 0, b: MOVIE }, MOVIE)).toBe(0);
  expect(slideOf({ a: 0, b: NEAREST }, MOVIE)).toBe(100);
  await fc.assert(
    fc.property(fc.double({ min: 0, max: 100, noNaN: true }), (s) => {
      expect(slideOf({ a: 0, b: spanAt(s, MOVIE) }, MOVIE)).toBeCloseTo(s, 5);
    }),
  );
  expect(slideOf({ a: 0, b: 10 }, 10)).toBe(100);
});

it("ลากปลายเลยอีกปลายไม่ได้ เหลืออย่างน้อยหนึ่งเฟรม", async () => {
  const s = { a: 100, b: 200 };
  expect(moveEdge(s, "in", 500, MOVIE)).toEqual({ a: 199, b: 200 });
  expect(moveEdge(s, "out", 3, MOVIE)).toEqual({ a: 100, b: 101 });
  expect(moveEdge(s, "out", MOVIE + 9, MOVIE)).toEqual({ a: 100, b: MOVIE });
  await fc.assert(
    fc.property(
      fc.double({ min: -1e6, max: 1e6, noNaN: true }),
      fc.constantFrom("in" as const, "out" as const),
      (f, e) => {
        const r = moveEdge(s, e, f, MOVIE);
        expect(Number.isInteger(r.a) && Number.isInteger(r.b) && r.b > r.a && r.a >= 0 && r.b <= MOVIE).toBe(true);
      },
    ),
  );
});

it("ดูดเข้าตัวที่ใกล้สุดไม่เกินแปดจุดของจอ", () => {
  const cuts = [50, 120, 400];
  expect(snapOf(118, cuts, 4)).toBe(120);
  expect(snapOf(123, cuts, 4)).toBeNull(); // สิบสองจุด ไกลไป
  expect(snapOf(122, cuts, SNAP_PX / 2)).toBe(120);
  expect(snapOf(10, [], 1)).toBeNull();
  expect(snapOf(9_999, cuts, 0.0001)).toBe(400);
  expect(snapOf(85, cuts, 0.1)).toBe(50); // ไกลเท่ากันสองข้าง เอาตัวก่อนหน้า
});

it("เห็นทั้งฉาก และฉากต้นเรื่องไม่เลยขอบ", () => {
  expect(around({ a: 1200, b: 1800 }, MOVIE)).toEqual({ a: 1050, b: 1950 });
  expect(around({ a: 0, b: 600 }, MOVIE)).toEqual({ a: 0, b: 900 });
  const one = around({ a: 700, b: 701 }, MOVIE);
  expect(one.b - one.a).toBe(NEAREST);
});

it("ช่องภาพเต็มแถบไม่มีรู ช่องละเฟรมเมื่อซูมสุด เลื่อนแล้วใช้ภาพเดิม", async () => {
  const near = cellsOf({ a: 100, b: 118 }, MOVIE, 1044);
  expect(near.map((c) => c.frame)).toEqual(Array.from({ length: 18 }, (_, i) => 100 + i));
  await fc.assert(
    fc.property(view, (v) => {
      const cells = cellsOf(v, MOVIE, 1044);
      expect(cells[0]!.left).toBeLessThanOrEqual(1e-6);
      cells.slice(1).forEach((c, i) => expect(c.left).toBeCloseTo(cells[i]!.left + cells[i]!.width, 4));
      const last = cells[cells.length - 1]!;
      expect(last.left + last.width).toBeGreaterThanOrEqual(1044 - 1e-3);
      expect(cells.length).toBeLessThan(40);
    }),
  );
  const before = new Set(cellsOf({ a: 1000, b: 11_000 }, MOVIE, 1044).map((c) => c.frame)),
    after = cellsOf({ a: 1500, b: 11_500 }, MOVIE, 1044);
  expect(after.filter((c) => !before.has(c.frame)).length).toBeLessThanOrEqual(2);
});

it("แถบฉากกว้างพอกด ไม่เลยขอบ ฉากซ้อนกันคนละแนว", async () => {
  const s = (id: string, from: number, to: number) => ({ id, from, to });
  expect(barsOf([s("ก", 0, 1)], 7200, 720)).toEqual([{ id: "ก", lane: 0, left: 0, width: BAR_MIN }]);
  expect(barsOf([s("ท้าย", 7199, 7200)], 7200, 720)[0]).toMatchObject({ left: 720 - BAR_MIN, width: BAR_MIN });
  expect(barsOf([s("ข", 500, 900), s("ก", 100, 600)], 1000, 1000).map((b) => [b.id, b.lane])).toEqual([
    ["ก", 0],
    ["ข", 1],
  ]);
  expect(barsOf([s("ก", 1, 2)], 0, 720)).toEqual([]);
  const some = fc.array(
    fc
      .tuple(fc.integer({ min: 0, max: 7000 }), fc.integer({ min: 1, max: 200 }))
      .map(([a, n]) => s(`${a}-${n}`, a, a + n)),
    { maxLength: 40 },
  );
  await fc.assert(
    fc.property(some, (list) => {
      for (const b of barsOf(list, 7200, 720)) {
        expect(b.width).toBeGreaterThanOrEqual(BAR_MIN);
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.left + b.width).toBeLessThanOrEqual(720 + 1e-6);
      }
    }),
  );
});
