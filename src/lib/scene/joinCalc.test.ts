/* ตัวคิดของการรวมฉาก ลำดับ รอยต่อ จำนวนเฟรม (BUGS ข้อ 1112) */
import { expect, it } from "vitest";
import { CURVES, curvePath } from "./curves";
import { framesAt, joinName, lateBy, moved, seamCap, seamsOf, seconds2 } from "./joinCalc";

it("ย้ายหนึ่งฉาก ที่เหลือเลื่อนตามลำดับเดิม", () => {
  expect(moved(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
  expect(moved(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]);
});

it("รอยต่อน้อยกว่าฉากหนึ่งตัวเสมอ รอยที่ยังไม่ได้ตั้งปิดไว้", () => {
  const half = { fade: 0.5, curve: "qsin" };
  expect(seamsOf([half], 3)).toEqual([half, { fade: 0, curve: "tri" }]);
  expect(seamsOf([half, half], 2)).toEqual([half]);
  expect(seamsOf([half], 0)).toEqual([]);
});

it("เสียงเบาหรือดังได้ไม่เกินครึ่งของฉากที่สั้นกว่า และไม่เกินสิบวินาที", () => {
  expect(seamCap({ from: 0, to: 3 }, { from: 10, to: 60 })).toBe(1.5);
  expect(seamCap({ from: 0, to: 300 }, { from: 0, to: 300 })).toBe(10);
  expect(seamCap({ from: 0, to: 1 / 24 }, { from: 0, to: 300 })).toBe(0.02);
});

it("เฟรมเรตเท่ากันนับเฟรมตรง ไม่เท่ากันบอกว่าใกล้เคียง", () => {
  const film = { frames: 240, seconds: 10, fps: 24 },
    tv = { frames: 300, seconds: 10, fps: 30 };
  expect(framesAt([film, film], 24)).toEqual({ frames: 480, exact: true });
  expect(framesAt([film, tv], 24)).toEqual({ frames: 480, exact: false });
  expect(framesAt([film, film], 60)).toEqual({ frames: 1200, exact: false });
});

it("จบช้าลงกี่เฟรม นับได้แม้ฉากเฟรมเดียวที่เวลาในไฟล์ปัดเป็นมิลลิวินาที", () => {
  const s = (from: number, to: number, a: number, b: number) => ({ from, to, frames: [a, b] as [number, number] });
  expect(lateBy(s(10, 20, 240, 479), { end: 20 })).toBe(0);
  expect(lateBy(s(10, 20, 240, 479), { end: 20 + 2 / 24 })).toBe(2);
  expect(lateBy(s(0.041, 0.083, 1, 1), { end: 0.25 })).toBe(4);
  // ปลายก่อนที่เลือกไม่ใช่จบช้าลง
  expect(lateBy(s(10, 20, 240, 479), { end: 19 })).toBe(0);
});

it("ตั้งชื่อให้ก่อน เรื่องเดียวใช้ชื่อเรื่อง ตัดอักษรที่ตั้งชื่อไฟล์ไม่ได้", () => {
  expect(joinName(["ดาวเหนือ (2023)", "ดาวเหนือ (2023)"])).toBe("ดาวเหนือ (2023) รวม 2 ฉาก");
  expect(joinName(["Alien: Earth", "Alien: Earth"])).toBe("Alien Earth รวม 2 ฉาก");
  expect(joinName(["ก", "ข", "ก"])).toBe("รวม 3 ฉากจาก 2 เรื่อง");
});

it("ตัวเลขไม่มีศูนย์ท้าย", () => {
  expect([2.5, 5.8333, 7].map(seconds2)).toEqual(["2.5", "5.83", "7"]);
});

it("โค้งทุกแบบเริ่มจากเงียบไปดังเต็ม ไม่ย้อนลง", () => {
  for (const { name, gain } of CURVES) {
    const at = Array.from({ length: 21 }, (_, i) => gain(i / 20));
    expect(at[0], name).toBeCloseTo(0, 3);
    expect(at[20], name).toBeCloseTo(1, 6);
    expect(
      at.every((v, i) => !i || v >= at[i - 1]! - 1e-9),
      name,
    ).toBe(true);
  }
  // ขาลงคือขาขึ้นกลับด้าน เริ่มที่บนสุดจบที่ล่างสุด
  expect(curvePath(CURVES[0]!, 10, 20, true)).toMatch(/^M0\.0 0\.0.*L10\.0 20\.0$/);
});
