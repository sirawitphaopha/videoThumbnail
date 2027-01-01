import { describe, expect, it } from "vitest";
import { batchSay, besideSay, leftList } from "./besideSay";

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

describe("บอกผลตั้งชื่อทั้งชุด (BUGS ข้อ 1526)", () => {
  const bad = { name: "ข.mkv", why: "ไฟล์ถูกเปิดอยู่" };
  it("ล้มกลางชุด ต้องบอกว่าเปลี่ยนไปแล้วกี่เรื่องและเรื่องไหนไม่ได้", () => {
    const say = batchSay({ done: 19, left: [], failed: [bad] });
    expect([say.kind, say.title]).toEqual(["warn", "เปลี่ยนชื่อแล้ว 19 เรื่อง ไม่ได้ 1 เรื่อง"]);
    expect(say.detail).toBe("ข.mkv ไฟล์ถูกเปิดอยู่");
  });
  it("ไม่ได้สักเรื่อง เป็นสีแดง", () => expect(batchSay({ done: 0, left: [], failed: [bad] }).kind).toBe("bad"));
  it("ครบทุกเรื่อง เป็นสีเขียว", () => expect(batchSay({ done: 2, left: [], failed: [] }).kind).toBe("ok"));
});
