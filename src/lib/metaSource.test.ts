/* เรื่องที่แก้เองต้องยังเป็นเรื่องที่แก้เอง หลังเลือกค่าจากเว็บเพิ่ม (BUGS ข้อ 1518) */
import { describe, expect, it } from "vitest";
import { addSite, isManual } from "./metaSource";

describe("แหล่งของข้อมูล", () => {
  it("รู้ว่าแก้เอง แม้มีชื่อเว็บต่อท้าย", () => {
    expect(["manual", "manual + FANZA", "FANZA + manual"].map(isManual)).toEqual([true, true, true]);
    expect(["FANZA", "nfo", "", "manually", undefined].map(isManual)).toEqual([false, false, false, false, false]);
  });
  it("เติมเว็บให้เรื่องที่แก้เอง ไม่ซ้ำ และคำว่าแก้เองไม่หาย", () => {
    expect(addSite("manual", "JavLibrary")).toBe("manual + JavLibrary");
    expect(addSite("manual + JavLibrary", "JavLibrary")).toBe("manual + JavLibrary");
  });
  it("เรื่องที่ไม่เคยแก้เอง เป็นของเว็บที่เพิ่งอ่าน", () => {
    expect([addSite("FANZA", "JavLibrary"), addSite(undefined, "WebView")]).toEqual(["JavLibrary", "WebView"]);
  });
});
