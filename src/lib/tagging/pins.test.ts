import { describe, expect, it } from "vitest";
import type { TagBody } from "../api";
import { addPin, dropPin, endWhy, patchPin, pinName, pinRange } from "./pins";

const EMPTY: TagBody = { spans: [], pins: [], cuts: null, done: false };
const male = (at: number) => ({ who: "male", how: "face", at, frame: at * 24 }) as const;

describe("หมุดฉากเสร็จ", () => {
  it("เริ่มดูก่อนหมุดสามสิบวินาที จบหลังหมุดสิบห้าวินาทีถ้ายังไม่ตั้ง", () => {
    expect(pinRange({ at: 600, end: null }, 7200)).toEqual({ from: 570, to: 615 });
    expect(pinRange({ at: 600, end: 640 }, 7200)).toEqual({ from: 570, to: 640 });
    expect(pinRange({ at: 600, end: 560 }, 7200)).toEqual({ from: 530, to: 560 });
    expect(pinRange({ at: 20, end: null }, 25)).toEqual({ from: 0, to: 25 });
    expect(pinRange({ at: 20, end: null }, 0)).toEqual({ from: 0, to: 35 });
  });
  it("เรียงตามเวลา กดซ้ำที่เดิมไม่ได้หมุดซ้อน แต่คนละแบบได้", () => {
    const one = addPin(addPin(EMPTY, male(90), "b"), male(30), "a");
    expect(one.pins.map((p) => p.id)).toEqual(["a", "b"]);
    expect(addPin(one, male(31), "c")).toBe(one);
    expect(addPin(one, { ...male(31), how: "mouth" }, "c").pins).toHaveLength(3);
  });
  it("ปักทั้งช่วงได้ ปักซ้ำด้วยช่วงใหม่หมุดเดิมเปลี่ยนตาม", () => {
    const one = addPin(EMPTY, { ...male(30), end: 48 }, "a");
    expect(one.pins[0]).toMatchObject({ at: 30, end: 48 });
    expect(addPin(one, { ...male(31), end: 60 }, "b").pins).toMatchObject([{ id: "a", at: 31, end: 60 }]);
    expect(addPin(one, male(31), "b")).toBe(one);
  });
  it("เสร็จที่ไหนมีเฉพาะผู้ชาย", () => {
    expect(addPin(EMPTY, { ...male(5), who: "female" }, "a").pins[0]!.how).toBeNull();
    expect(pinName({ who: "male", how: null })).toBe("ผู้ชายเสร็จ");
    expect(pinName({ who: "male", how: "many" })).toBe("ผู้ชายเสร็จหลายคน");
    expect(pinName({ who: "male", how: "body" })).toBe("ผู้ชายเสร็จตัว");
    expect(pinName({ who: "swallow", how: null })).toBe("กลืนน้ำ");
  });
  it("แก้และลบเฉพาะหมุดนั้น", () => {
    const two = addPin(addPin(EMPTY, male(30), "a"), male(90), "b");
    expect(patchPin(two, "a", { end: 44 }).pins.map((p) => p.end)).toEqual([44, null]);
    expect(patchPin(two, "a", { at: 200 }).pins.map((p) => p.id)).toEqual(["b", "a"]);
    expect(dropPin(two, "a").pins.map((p) => p.id)).toEqual(["b"]);
  });
  it("จุดจบอยู่ก่อนจุดที่เริ่มดูไม่ได้", () => {
    expect(endWhy({ at: 600 }, 580)).toBeNull();
    expect(endWhy({ at: 600 }, 570)).toMatch(/หลังจุดที่เริ่มดู/);
  });
});
