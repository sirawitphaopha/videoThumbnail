// เทสตัวคิดจุดเริ่มกับจุดจบของฉากตอนดูหนัง (BUGS ข้อ 1112)
import { describe, expect, it } from "vitest";
import { Framerate } from "../../lib/vidFrames";
import { grabWhy, lengthText, markAt, spanText, type Marks } from "./sceneMarkCalc";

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

  it("แตกเฟรมไม่ได้เฉพาะช่วงที่ยาวเกิน 10 วินาที", () => {
    const fr = Framerate.fps(24, 5000);
    expect(grabWhy(fr, null)).toBeNull();
    expect(grabWhy(fr, { a: 0, b: 239 })).toBeNull();
    expect(grabWhy(fr, { a: 0, b: 240 })).toBe("ช่วงนี้ยาว 10.1 วินาที แตกเฟรมได้ไม่เกิน 10 วินาที");
    expect(grabWhy(fr, { a: 0, b: 2999 })).toBe("ช่วงนี้ยาว 2:05 นาที แตกเฟรมได้ไม่เกิน 10 วินาที");
  });
});
