import { describe, expect, it } from "vitest";
import { turnVolume } from "./useVolumeWheel";

describe("หมุนล้อปรับความดัง (BUGS ข้อ 1249)", () => {
  it("หมุนขึ้นหนึ่งรอบดังขึ้น 5 หมุนลงเบาลง 5", () => {
    expect(turnVolume(50, 150, 0, -100)).toEqual({ volume: 55, rest: 0 });
    expect(turnVolume(50, 150, 0, 100)).toEqual({ volume: 45, rest: 0 });
  });
  it("ไม่เกินค่าสูงสุดของแถบ และไม่ต่ำกว่าศูนย์", () => {
    expect(turnVolume(148, 150, 0, -100).volume).toBe(150);
    expect(turnVolume(98, 100, 0, -300).volume).toBe(100);
    expect(turnVolume(3, 150, 0, 100).volume).toBe(0);
  });
  it("ทัชแพดหมุนทีละนิด ครบรอบแล้วค่อยขยับ", () => {
    const a = turnVolume(50, 150, 0, -60);
    expect(a).toEqual({ volume: 50, rest: 60 });
    expect(turnVolume(a.volume, 150, a.rest, -60)).toEqual({ volume: 55, rest: 20 });
  });
  it("ล้อที่ส่งมาเป็นบรรทัด สามบรรทัดกับอีกนิดคือหนึ่งรอบ", () => {
    expect(turnVolume(50, 150, 1, -3, 1).volume).toBe(55);
  });
});
