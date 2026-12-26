import { describe, expect, it } from "vitest";
import { addCut, cutAt, cutsOf, dropCut, moveCut } from "./cuts";

const MADE = [
  { at: 600, sure: true },
  { at: 640, sure: false },
  { at: 1500, sure: false },
  { at: 3000, sure: true },
];
describe("เส้นแบ่งซีน", () => {
  it("ยังไม่เคยแก้ใช้เส้นที่แน่ ที่ไม่แน่เป็นแค่คำแนะนำ และไม่บอกซ้ำใกล้เส้นที่มีแล้ว", () => {
    expect(cutsOf(null, MADE)).toEqual({ list: [600, 3000], own: false, maybe: [1500] });
  });
  it("แก้เองแล้วใช้ของผู้ใช้ เส้นที่ลบไปไม่กลับมา", () => {
    expect(cutsOf([], MADE)).toEqual({ list: [], own: true, maybe: [640, 1500] });
    expect(cutsOf([1510], MADE).maybe).toEqual([640]);
  });
  it("เพิ่มแล้วเรียงตามเวลา ชิดเส้นเดิมหรือหัวท้ายเรื่องไม่เพิ่ม", () => {
    const list = [600, 3000];
    expect(addCut(list, 1500, 7200)).toEqual([600, 1500, 3000]);
    for (const t of [602, 2, 7199]) expect(addCut(list, t, 7200)).toBe(list);
  });
  it("ลากแล้วไม่ข้ามเส้นข้าง ๆ", () => {
    const list = [600, 1500, 3000];
    expect(moveCut(list, 1500, 1600, 7200)).toEqual([600, 1600, 3000]);
    expect(moveCut(list, 1500, 9000, 7200)).toEqual([600, 2995, 3000]);
    expect(moveCut(list, 600, -50, 7200)[0]).toBe(5);
    expect(moveCut(list, 77, 90, 7200)).toBe(list);
  });
  it("ลบกับหาเส้นตรงภาพที่เห็น", () => {
    const list = [600, 3000];
    expect(dropCut(list, 600)).toEqual([3000]);
    expect(dropCut(list, 601)).toBe(list);
    expect([cutAt(list, 600.4), cutAt(list, 700)]).toEqual([600, null]);
  });
});
