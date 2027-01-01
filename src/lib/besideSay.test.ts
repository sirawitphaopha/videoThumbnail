import { describe, expect, it } from "vitest";
import { besideSay, leftList } from "./besideSay";

const left = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `ก.${i}.srt`, why: "มีไฟล์ชื่อนี้อยู่แล้ว" }));

describe("บอกเรื่องไฟล์ข้างหนังหลังเปลี่ยนชื่อ (BUGS ข้อ 1526)", () => {
  it("ไม่มีไฟล์ข้างหนัง ไม่บอกอะไร", () => expect(besideSay({ followed: 0, left: [] })).toBeNull());
  it("ตามไปครบ บอกจำนวน", () => expect(besideSay({ followed: 3, left: [] })?.detail).toContain("ตาม 3 ไฟล์"));
  it("ตามไปบางไฟล์ ต้องเตือน ไม่ใช่แถบเขียว", () => {
    const say = besideSay({ followed: 3, left: left(1) });
    expect(say?.kind).toBe("warn");
    expect(say?.detail).toBe("ก.0.srt มีไฟล์ชื่อนี้อยู่แล้ว");
  });
  it("หลายไฟล์ บอกสามชื่อกับจำนวนที่เหลือ", () => expect(leftList(left(5))).toMatch(/^ก\.0.*ก\.2\.srt.*และอีก 2 ไฟล์$/));
});
