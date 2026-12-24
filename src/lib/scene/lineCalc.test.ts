import { describe, expect, it } from "vitest";
import type { VidTable } from "../api";
import { Framerate } from "../vidFrames";
import { lineFrames, otherKeys, widen } from "./lineCalc";

/** หนัง count เฟรม · base start แบบไฟล์ที่ภาพเริ่มช้ากว่าเวลาของไฟล์ */
const film = (fps: number, count: number, { base = 0, start = 0 } = {}) =>
  ({ times: Array.from({ length: count }, (_, i) => Math.round((i * 1000) / fps)), base, start }) as VidTable;
const framesIn = (t: VidTable, from: number, to: number) => lineFrames({ from, to }, Framerate.times(t.times), t);

describe("lineFrames", () => {
  const t = film(24, 3600);
  it("เริ่มเฟรมที่เห็นตอนประโยคขึ้น จบเฟรมที่เห็นก่อนประโยคหาย", () => {
    expect(framesIn(t, 20.02, 22.48)).toEqual({ a: 480, b: 540 });
    expect(framesIn(t, 42.51, 45.1)).toEqual({ a: 1020, b: 1083 });
  });
  it("ประโยคจบตรงขอบเฟรมพอดี ไม่เอาเฟรมถัดไป", () => {
    expect(framesIn(t, 10, 12.5)).toEqual({ a: 240, b: 300 });
  });
  it("คลุมทั้งประโยคและเกินข้างละไม่ถึงหนึ่งเฟรม ทุกเฟรมเรต", () => {
    for (const fps of [23.976, 25, 29.97, 59.94]) {
      const m = film(fps, 4000);
      for (let s = 1; s < 30; s += 0.37) {
        const { a, b } = framesIn(m, s, s + 1.234),
          [from, to] = [m.times[a]!, m.times[b]!];
        // ตารางเก็บเวลาเป็นมิลลิวินาทีเต็ม เผื่อหนึ่ง
        expect(from).toBeLessThanOrEqual(s * 1000 + 1);
        expect(s * 1000 - from).toBeLessThan(1000 / fps + 1);
        expect(to).toBeGreaterThanOrEqual((s + 1.234) * 1000 - 1);
        expect(to - (s + 1.234) * 1000).toBeLessThan(1000 / fps + 1);
      }
    }
  });
  it("หนังที่ภาพเริ่มช้า คิดจากเวลาในไฟล์", () => {
    // เฟรมแรกอยู่ที่ครึ่งวินาทีของไฟล์
    expect(framesIn(film(24, 3600, { base: 500 }), 10.5, 11.5)).toEqual({ a: 240, b: 264 });
  });
  it("ประโยคที่เลยท้ายเรื่องหรือสั้นกว่าหนึ่งเฟรม ยังได้อย่างน้อยหนึ่งเฟรมในเรื่อง", () => {
    expect(framesIn(film(24, 48), 1.9, 30)).toEqual({ a: 45, b: 48 });
    expect(framesIn(film(24, 48), 50, 52)).toEqual({ a: 47, b: 48 });
    expect(framesIn(t, 10.01, 10.02)).toEqual({ a: 240, b: 241 });
  });
});

describe("widen", () => {
  const cuts = [0, 96, 192, 480, 576];
  it("ขยายออกอย่างเดียว ปลายที่ตรงจุดเปลี่ยนฉากอยู่แล้วคงเดิม", () => {
    expect(widen({ a: 200, b: 260 }, cuts, 700)).toEqual({ a: 192, b: 480 });
    expect(widen({ a: 192, b: 480 }, cuts, 700)).toEqual({ a: 192, b: 480 });
  });
  it("เลยจุดสุดท้ายถึงท้ายเรื่อง ไม่รู้จุดเปลี่ยนฉากเลยได้ทั้งเรื่อง", () => {
    expect(widen({ a: 600, b: 640 }, cuts, 700)).toEqual({ a: 576, b: 700 });
    expect(widen({ a: 10, b: 20 }, [], 700)).toEqual({ a: 0, b: 700 });
  });
});

describe("otherKeys", () => {
  it("แปลงได้สองทิศ", () => {
    expect(otherKeys("mtg]")).toBe("ทะเล");
    expect(otherKeys("้ฟพินพ")).toBe("harbor");
  });
  it("ญี่ปุ่นกับตัวเลขไม่มีอีกแป้น", () => {
    expect(otherKeys("海")).toBeNull();
    expect(otherKeys("1999")).toBeNull();
  });
});
