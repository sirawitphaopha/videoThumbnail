import { describe, expect, it } from "vitest";
import type { LinkPick } from "./api";
import { cropKind, cropStart } from "./cropStart";

const set = { posterFormat: "jpg", jpgQuality: 90 };
const pick = (x: Partial<LinkPick>) =>
  ({ path: "a.png", geo: { x: 0, y: 0, w: 1, h: 1 }, ...x }) as unknown as LinkPick;

describe("ค่าที่หน้าครอปของปกจับคู่เปิดขึ้นมา", () => {
  it("เคยเลือก PNG หรือคุณภาพอื่นไว้ ใช้ค่านั้น", () => {
    expect(cropKind(pick({ format: "png", quality: 55 }), set)).toEqual({ format: "png", quality: 55 });
    expect(cropStart(pick({ format: "png", quality: 55 }), set)).toMatchObject({ format: "png", quality: 55 });
  });
  it("ไม่เคยเลือก ใช้ค่าจากหน้าตั้งค่า", () => {
    expect(cropKind(pick({ format: null, quality: null }), { posterFormat: "png", jpgQuality: 75 })).toEqual({
      format: "png",
      quality: 75,
    });
    expect(cropKind(null, null)).toEqual({ format: "jpg", quality: 90 });
  });
  it("ยังไม่เคยครอป เริ่มใหม่จากกลางรูป", () => {
    expect(cropStart(pick({ geo: null }), set)).toBeNull();
  });
});
