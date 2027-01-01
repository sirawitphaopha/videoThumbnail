import { describe, expect, it } from "vitest";
import { loadedSay, readsOnStart } from "./loadedSay";

const none = { folders: 0, adult: null };

describe("แถบแจ้งตอนไฟล์ตั้งค่าเสียหรือหาย (BUGS ข้อ 1526)", () => {
  it("ไฟล์ปกติกับเปิดครั้งแรก ไม่บอกอะไร", () => {
    expect(loadedSay({ loadedFrom: "file", recovered: none, resetFields: [] })).toBeNull();
    expect(loadedSay({ loadedFrom: "new", recovered: none, resetFields: [] })).toBeNull();
  });
  it("ไฟล์หายแต่คลังยังมีหนัง บอกว่าคืนโฟลเดอร์ให้แล้ว", () => {
    const say = loadedSay({ loadedFrom: "new", recovered: { folders: 3, adult: 1 }, resetFields: [] });
    expect(say?.title).toContain("หายไป");
    expect(say?.detail).toContain("3 โฟลเดอร์คืนจากชั้นวางแล้ว เป็นของคลังหนังผู้ใหญ่ 1 โฟลเดอร์");
  });
  it("ไม่รู้ว่าโฟลเดอร์ไหนเป็นคลังผู้ใหญ่ ต้องเตือนให้ย้ายกลับเอง", () => {
    const say = loadedSay({ loadedFrom: "defaults", recovered: { folders: 2, adult: null }, resetFields: [] });
    expect(say?.detail).toContain("ให้ย้ายกลับที่หน้าตั้งค่า");
  });
  it("ช่องโฟลเดอร์เสีย ห้ามบอกว่ารายชื่อโฟลเดอร์ยังอยู่ครบ", () => {
    const lost = loadedSay({ loadedFrom: "partial", recovered: none, resetFields: ["folders"] });
    expect(lost?.detail).not.toContain("หนังยังอยู่ครบ");
    expect(lost?.detail).toContain("เพิ่มโฟลเดอร์ใหม่");
    const other = loadedSay({ loadedFrom: "partial", recovered: none, resetFields: ["tone", "sort"] });
    expect(other?.detail).toContain("เสีย 2 ช่อง");
    expect(other?.detail).toContain("รายชื่อโฟลเดอร์หนังยังอยู่ครบ");
  });
});

describe("อ่านโฟลเดอร์ตอนเปิดโปรแกรม (BUGS ข้อ 1526)", () => {
  const on = (folders: string[], adultFolders: string[], rescanOnStart = true) =>
    readsOnStart({ folders, adultFolders, rescanOnStart });
  it("มีแต่โฟลเดอร์คลังผู้ใหญ่ก็อ่าน", () => expect(on([], ["D:\\ก"])).toBe(true));
  it("ไม่มีโฟลเดอร์เลย หรือปิดสวิตช์ ไม่อ่าน", () => {
    expect(on([], [])).toBe(false);
    expect(on(["D:\\ก"], [], false)).toBe(false);
  });
});
