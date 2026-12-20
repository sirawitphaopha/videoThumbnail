import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { Framerate, dummyName, dummyRate, parseDummy } from "./vidFrames";

/* ซับขึ้นและหายตรงเฟรมหรือไม่ ขึ้นกับตัวแปลงเวลาเป็นเลขเฟรมตัวเดียว ผิดหนึ่งมิลลิวินาทีคือซับค้างไปอีกเฟรม */
const RATES: [number, number][] = [
  [24000, 1001],
  [24, 1],
  [25, 1],
  [30000, 1001],
  [50, 1],
  [60000, 1001],
  [120, 1],
];
const rate = fc.constantFrom(...RATES).map(([n, d]) => Framerate.ratio(n, d)!);
/** ตารางเวลาเฟรมของหนังที่อัตราเฟรมไม่คงที่ ห่างกัน 1 ถึง 200 ms */
const table = fc
  .array(fc.integer({ min: 1, max: 200 }), { minLength: 2, maxLength: 300 })
  .map((gaps) => Framerate.times(gaps.reduce<number[]>((t, g) => [...t, (t.at(-1) ?? 0) + g], [0])));
const frame = fc.integer({ min: 0, max: 250_000 });

describe("เวลากับเลขเฟรม", () => {
  test("แปลงเฟรมเป็นเวลาแล้วแปลงกลับ ได้เฟรมเดิม", async () => {
    await fc.assert(fc.property(rate, frame, (r, f) => r.frameAt(r.timeAt(f)) === f));
  });

  test("ตารางเฟรมของหนัง แปลงไปกลับได้เฟรมเดิมทุกเฟรม", async () => {
    await fc.assert(
      fc.property(table, (r) => {
        for (let f = 0; f < r.count; f++) expect(r.frameAt(r.timeAt(f))).toBe(f);
      }),
    );
  });

  test("เวลาเริ่มและเวลาจบของซับที่คิดจากเฟรม ชี้กลับมาเฟรมนั้น", async () => {
    await fc.assert(
      fc.property(rate, frame, (r, f) => {
        expect(r.frameAt(r.timeAt(f, "start"), "start")).toBe(f);
        expect(r.frameAt(r.timeAt(f, "end"), "end")).toBe(f);
      }),
    );
  });

  test("ซับที่เริ่มและจบเฟรมเดียวกัน เวลาจบอยู่หลังเวลาเริ่มเสมอ", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(rate, table),
        fc.integer({ min: 0, max: 290 }),
        (r, f) => r.timeAt(f, "end") > r.timeAt(f, "start"),
      ),
    );
  });

  test("เวลาเดินหน้า เลขเฟรมไม่ถอยหลัง รวมเวลาที่เลยท้ายหนัง", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(rate, table),
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 0, max: 5000 }),
        (r, ms, more) => r.frameAt(ms) <= r.frameAt(ms + more),
      ),
    );
  });
});

describe("วิดีโอจำลอง", () => {
  test("ชื่อที่เขียนลงไฟล์ ASS อ่านกลับได้ค่าเดิม", async () => {
    const byte = fc.integer({ min: 0, max: 255 }),
      size = fc.integer({ min: 1, max: 8000 });
    const spec = fc.record({
      fps: fc.constantFrom("24000/1001", "25", "23.976"),
      frames: size,
      w: size,
      h: size,
      r: byte,
      g: byte,
      b: byte,
      pattern: fc.boolean(),
    });
    await fc.assert(
      fc.property(spec, (d) => {
        expect(parseDummy(dummyName(d))).toEqual(d);
      }),
    );
  });

  test("อัตราเฟรมที่อ่านไม่ได้ ได้ค่าว่าง ไม่ล้ม", () => {
    for (const bad of ["", "abc", "0", "24/0", "-25", "1001", "24000/1001/2"]) expect(dummyRate(bad)).toBeNull();
  });
});
