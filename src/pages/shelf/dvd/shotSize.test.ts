/* ขนาดรูปของชั้นที่บันทึก ทุกเรื่องอยู่ครบ ทรงตรงตามที่เลือก (BUGS ข้อ 1399) */
import { describe, expect, it } from "vitest";
import { shelfHeight, roomOf } from "./shelfRoom";
import { frame, pixels, SHAPES, SIDE_MAX, tooBig } from "./shotSize";

const labels = (n: number) => Array.from({ length: n }, (_, i) => `ค่าย ${Math.floor(i / 30)}`);

describe("จัดชั้นให้พอดีทรงรูป", () => {
  it.each([1, 5, 60, 941, 3000])("%i เรื่อง ทุกทรงมีครบ ไม่เลยขอบชั้น", (n) => {
    for (const { id } of SHAPES) {
      const f = frame(labels(n), "wood", id, 125);
      expect(f.lay.slots).toHaveLength(n);
      expect(Math.max(...f.lay.slots.map((s) => s.row))).toBeLessThan(f.lay.rows);
      expect(Math.max(...f.lay.slots.map((s) => s.x))).toBeLessThanOrEqual(f.room);
      expect(f.tall).toBe(shelfHeight(f.lay.rows));
      expect(f.room).toBe(roomOf(f.wide, "wood"));
    }
  });
  it("ใช้แถวน้อยที่สุดที่ใส่ครบ กล่องใหญ่ที่สุด", () => {
    const f = frame(labels(941), "wood", "wide", 125),
      less = shelfHeight(f.lay.rows - 1);
    const tight = frame(labels(941), "wood", "screen", (less * 16) / 9);
    expect(tight.lay.rows).toBeGreaterThan(f.lay.rows - 1);
  });
});

describe("ขนาดรูปเป็นจุด", () => {
  it("ทรงที่กำหนดสัดส่วน ได้ขนาดมาตรฐานพอดี", () => {
    const of = (id: "wide" | "tall" | "square") => pixels(frame(labels(941), "steel", id, 125), id, 3840);
    expect(of("wide")).toEqual({ w: 3840, h: 2160 });
    expect(of("tall")).toEqual({ w: 2160, h: 3840 });
    expect(of("square")).toEqual({ w: 3840, h: 3840 });
  });
  it("เหมือนบนจอ เลือกความกว้าง สูงตามจำนวนแถว", () => {
    const f = frame(labels(941), "plain", "screen", 125),
      p = pixels(f, "screen", 2560);
    expect(p.w).toBe(2560);
    expect(p.h / p.w).toBeCloseTo(f.tall / f.wide, 3);
  });
  it("ใหญ่หรือเล็กเกินบอกเหตุผล ขนาดปกติไม่บอก", () => {
    expect(tooBig({ w: 3840, h: 2160 })).toBe("");
    expect(tooBig({ w: 7680, h: 7680 })).toBe("");
    expect(tooBig({ w: 100, h: 56 })).toContain("ไม่ต่ำกว่า");
    expect(tooBig({ w: 2000, h: SIDE_MAX + 1 })).toContain("ด้านยาวเกิน");
    expect(tooBig({ w: 12000, h: 12000 })).toContain("เล็กลง");
  });
});
