/* ขีดเวลาและคลื่นเสียงของเส้นซูม (BUGS ข้อ 1112) */
import * as fc from "fast-check";
import { expect, it } from "vitest";
import { Framerate } from "../vidFrames";
import { clock1, longText, scaleOf } from "./scale";
import { NEAREST } from "./strip";
import { askFor, barsAt, enough } from "./wave";

const fr = Framerate.times(Array.from({ length: 5_000 }, (_, i) => Math.round((i * 1001) / 24)));

it("เวลาหนึ่งตำแหน่งปัดลง ไม่กระโดดไปวินาทีถัดไป", () => {
  expect(clock1(59_999)).toBe("0:59.9");
  expect(clock1(3_661_050)).toBe("1:01:01.0");
  expect(clock1(-5)).toBe("0:00.0");
});

it("ฉากสั้นกว่าวินาทีบอกเป็นเฟรม", () => {
  expect(longText(1, 42)).toBe("1 เฟรม");
  expect(longText(48, 2_002)).toBe("0:02");
  expect(longText(48, 2_002, true)).toBe("0:02.0");
});

it("ซูมสุดเป็นเลขเฟรมกลางช่อง ซูมไกลเป็นเวลา", () => {
  const near = scaleOf({ a: 100, b: 100 + NEAREST }, 1_080, fr);
  expect(near.map((m) => m.text)).toEqual(["100", "102", "104", "106", "108", "110", "112", "114", "116"]);
  expect(near[0]!.x).toBeCloseTo(30);
  expect(scaleOf({ a: 0, b: 5_000 }, 1_080, fr).every((m) => /^\d+:\d\d$/.test(m.text))).toBe(true);
});

it("ป้ายไม่ชนกันและไม่ล้นขอบ ทุกระดับซูม", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 4_900 }),
      fc.integer({ min: NEAREST, max: 5_000 }),
      fc.integer({ min: 600, max: 2_400 }),
      (a, span, width) => {
        const list = scaleOf({ a, b: Math.min(a + span, 5_000) }, width, fr);
        list.forEach((m, i) => {
          expect(m.x).toBeGreaterThan(20);
          expect(m.x).toBeLessThan(width - 20);
          if (i) expect(m.x - list[i - 1]!.x).toBeGreaterThan(80);
        });
      },
    ),
  );
});

it("คลื่นเสียงวาดจากชิ้นละเอียดก่อน ช่วงที่ยังไม่มีเป็น null", () => {
  const rough = { from: 0, to: 100, peaks: Array(100).fill(0.2) as number[], done: true },
    sharp = { from: 10, to: 20, peaks: Array(200).fill(0.9) as number[], done: true };
  expect(barsAt([rough, sharp], 5, 25, 4)).toEqual([0.2, 0.9, 0.9, 0.2]);
  expect(barsAt([sharp], 5, 25, 4)).toEqual([null, 0.9, 0.9, null]);
  // ชิ้นละเอียดกว่าแต่อ่านไม่ครบ ท้ายช่วงเป็นศูนย์ปลอม
  expect(barsAt([rough, { ...sharp, done: false }], 5, 25, 4)).toEqual([0.2, 0.2, 0.2, 0.2]);
});

it("ขอเผื่อข้างละครึ่งจอ ได้มาแล้วซูมในช่วงเดิมไม่ขอใหม่จนหยาบเกินไป", () => {
  const ask = askFor(50, 60, 300, 100);
  expect(ask).toEqual({ from: 45, to: 65, points: 600 });
  expect(askFor(0, 100, 300, 100)).toEqual({ from: 0, to: 100, points: 300 });
  const got = [{ from: 45, to: 65, peaks: Array(600).fill(0.1) as number[], done: true }];
  expect(enough(got, 48, 58, 300)).toBe(true);
  expect(enough(got, 50, 53, 300)).toBe(false);
  expect(enough(got, 60, 70, 300)).toBe(false);
  expect(enough([{ ...got[0]!, old: true }], 48, 58, 300)).toBe(false);
});
