// เทสตัวคิดจุดเริ่มกับจุดจบของฉากตอนดูหนัง (BUGS ข้อ 1112)
import { describe, expect, it } from "vitest";
import { Framerate } from "../../lib/vidFrames";
import {
  dropMark,
  grabRange,
  grabWhy,
  hasMark,
  keepWhy,
  lengthText,
  markAt,
  rangeTo,
  spanText,
  strayed,
  type Marks,
} from "./sceneMarkCalc";

const none: Marks = { range: null, edge: null };

describe("ตั้งจุด", () => {
  it("จุดเดียวรออีกจุด ตั้งซ้ำข้างเดิมย้ายจุด", () => {
    const one = markAt(none, "a", 100);
    expect(one).toEqual({ range: null, edge: { side: "a", n: 100 } });
    expect(markAt(one, "a", 140)).toEqual({ range: null, edge: { side: "a", n: 140 } });
  });

  it("ครบสองจุดเป็นช่วง ยาวเท่าไหร่ก็ได้", () => {
    expect(markAt(markAt(none, "a", 100), "b", 90_000)).toEqual({ range: { a: 100, b: 90_000 }, edge: null });
  });

  it("จบก่อนเริ่มสลับให้เอง ทั้งตั้งเริ่มก่อนและตั้งจบก่อน", () => {
    expect(markAt(markAt(none, "a", 960), "b", 720).range).toEqual({ a: 720, b: 960 });
    expect(markAt(markAt(none, "b", 720), "a", 960).range).toEqual({ a: 720, b: 960 });
    expect(markAt({ range: { a: 500, b: 700 }, edge: null }, "b", 300).range).toEqual({ a: 300, b: 500 });
  });

  it("เฟรมเดียวก็เป็นฉากได้", () => {
    expect(markAt(markAt(none, "a", 42), "b", 42).range).toEqual({ a: 42, b: 42 });
  });

  it("ครบสองจุดแล้วขยับทีละข้างได้", () => {
    const full: Marks = { range: { a: 100, b: 200 }, edge: null };
    expect(markAt(full, "a", 150).range).toEqual({ a: 150, b: 200 });
    expect(markAt(full, "b", 400).range).toEqual({ a: 100, b: 400 });
  });

  it("ครบสองจุดแล้วตั้งจุดเริ่มเลยจุดจบ เริ่มฉากใหม่", () => {
    expect(markAt({ range: { a: 100, b: 200 }, edge: null }, "a", 300)).toEqual({
      range: null,
      edge: { side: "a", n: 300 },
    });
  });
});

describe("เอาจุดออก (BUGS ข้อ 1456)", () => {
  const start: Marks = { range: null, edge: { side: "a", n: 100 } },
    full: Marks = { range: { a: 100, b: 200 }, edge: null };

  it("มีจุดเดียว เอาออกแล้วไม่เหลืออะไร", () => {
    expect(dropMark(start, "a")).toEqual(none);
  });

  it("ครบสองจุด เอาออกข้างเดียว อีกข้างอยู่ที่เดิม", () => {
    expect(dropMark(full, "a")).toEqual({ range: null, edge: { side: "b", n: 200 } });
    expect(dropMark(full, "b")).toEqual(start);
  });

  it("เอาข้างที่ไม่ได้ตั้งออก จุดที่มีไม่หาย", () => {
    expect(dropMark(start, "b")).toEqual(start);
    expect(dropMark(none, "a")).toEqual(none);
  });

  it("รู้ว่าข้างไหนตั้งไว้แล้ว", () => {
    expect([none, start, full].map((m) => [hasMark(m, "a"), hasMark(m, "b")])).toEqual([
      [false, false],
      [true, false],
      [true, true],
    ]);
  });
});

describe("ช่วงที่จะเก็บ (BUGS ข้อ 1463)", () => {
  it("ครบสองจุดใช้ช่วงนั้น จุดเดียวอีกปลายคือภาพที่เห็น", () => {
    expect(rangeTo({ range: { a: 10, b: 20 }, edge: null }, 500)).toEqual({ a: 10, b: 20 });
    expect(rangeTo({ range: null, edge: { side: "a", n: 10 } }, 50)).toEqual({ a: 10, b: 50 });
    expect(rangeTo({ range: null, edge: { side: "b", n: 80 } }, 50)).toEqual({ a: 50, b: 80 });
  });

  it("ไม่ได้ตั้งจุดใช้ช่วงที่เลือกค้างไว้ ตั้งจุดใหม่แล้วจุดใหม่ชนะ (BUGS ข้อ 1467)", () => {
    const picked = { a: 10, b: 20 };
    expect(rangeTo({ ...none, picked }, 900)).toEqual(picked);
    expect(keepWhy({ ...none, picked }, 900)).toBeNull();
    expect(rangeTo({ range: null, edge: { side: "a", n: 800 }, picked }, 900)).toEqual({ a: 800, b: 900 });
    expect(rangeTo({ range: null, edge: { side: "a", n: 900 }, picked }, 900)).toBeNull();
  });

  it("เก็บไม่ได้บอกว่าต้องทำอะไรก่อน", () => {
    expect(keepWhy(none, 50)).toContain("กดเริ่มฉาก");
    expect(keepWhy({ range: null, edge: { side: "a", n: 50 } }, 50)).toContain("จนฉากจบ");
    expect(keepWhy({ range: null, edge: { side: "a", n: 10 } }, 50)).toBeNull();
  });
});

describe("ข้อความ", () => {
  it("ความยาวเปลี่ยนหน่วยตามขนาด", () => {
    expect([42, 5_000, 59_900, 125_300, 3_725_000].map(lengthText)).toEqual([
      "0.04 วินาที",
      "5.0 วินาที",
      "59.9 วินาที",
      "2:05 นาที",
      "1:02:05 ชั่วโมง",
    ]);
  });

  it("เวลาเริ่มกับจบ ฉากสั้นบอกถึงมิลลิวินาที", () => {
    expect(spanText(83_000, 105_000)).toBe("1:23 ถึง 1:45");
    expect(spanText(83_100, 83_400)).toBe("1:23.100 ถึง 1:23.400");
  });

  it("แตกเฟรมใช้ช่วงที่เลือกค้างไว้ได้ ยาวเกินให้ถามช่วงใหม่ (BUGS ข้อ 1471)", () => {
    const fr = Framerate.fps(24, 5000),
      long = { a: 0, b: 2999 };
    expect(grabRange(fr, { ...none, picked: { a: 0, b: 100 } })).toEqual({ a: 0, b: 100 });
    expect(grabRange(fr, { ...none, picked: long })).toBeNull();
    expect(grabRange(fr, { range: long, edge: null })).toEqual(long);
  });

  it("แตกเฟรมไม่ได้เฉพาะช่วงที่ยาวเกิน 10 วินาที", () => {
    const fr = Framerate.fps(24, 5000);
    expect(grabWhy(fr, null)).toBeNull();
    expect(grabWhy(fr, { a: 0, b: 239 })).toBeNull();
    expect(grabWhy(fr, { a: 0, b: 240 })).toBe("ช่วงนี้ยาว 10.1 วินาที แตกเฟรมได้ไม่เกิน 10 วินาที");
    expect(grabWhy(fr, { a: 0, b: 2999 })).toBe("ช่วงนี้ยาว 2:05 นาที แตกเฟรมได้ไม่เกิน 10 วินาที");
  });
});

it("หนังออกไปจากช่วงที่เลือกค้างไว้แล้วเลิกเลือก ช่วงที่กำลังครอบอยู่ไม่โดน (BUGS ข้อ 1476)", () => {
  const picked = { a: 100, b: 200 },
    held = { range: null, edge: null, picked };
  expect([100, 200, 248].map((n) => strayed(held, n, 48))).toEqual([false, false, false]);
  expect([51, 249, 9000].map((n) => strayed(held, n, 48))).toEqual([true, true, true]);
  expect(strayed({ ...held, range: picked }, 9000, 48)).toBe(false);
  expect(strayed({ ...held, picked: null }, 9000, 48)).toBe(false);
});
