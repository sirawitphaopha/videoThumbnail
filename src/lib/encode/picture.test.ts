/* ขนาดภาพของไฟล์ใหม่ต้องตรงกับฝั่ง Rust (BUGS ข้อ 1069) · ตัวเลขทุกข้อยกจาก src-tauri/src/vencode/filters_tests.rs */
import { expect, it } from "vitest";
import type { Edges, PictureFilters } from "../api";
import { FILTERS_OFF } from "./filtersOff";
import { layoutOf, outSize, sizeWhy } from "./picture";

const movie = (width: number, height: number, sar = "1:1", rotation = 0) => ({ width, height, sar, rotation });
const pic = (short: number, aspect = "", aspectFit = "") => ({ short, aspect, aspectFit });
const size = (p: ReturnType<typeof pic>, v: ReturnType<typeof movie>, chroma = "420") => {
  const s = outSize(p, v, chroma);
  return [s.w, s.h];
};

it("เลขที่เลือกคือด้านสั้น และไม่ขยายภาพ", () => {
  expect(size(pic(720), movie(1920, 1080))).toEqual([1280, 720]);
  expect(size(pic(720), movie(1920, 800))).toEqual([1728, 720]);
  expect(size(pic(1080), movie(1080, 1920))).toEqual([1080, 1920]);
  expect(size(pic(1080), movie(1280, 720))).toEqual([1280, 720]);
  expect(size(pic(718), movie(1917, 803))).toEqual([1714, 718]);
});

it("ตัดเป็นแนวตั้งจากกลางภาพ", () => {
  expect(size(pic(1080, "9:16", "crop"), movie(1920, 1080))).toEqual([606, 1080]);
  expect(size(pic(1080, "9:16", "crop"), movie(3840, 2160))).toEqual([1080, 1920]);
  expect(size(pic(0, "1:1"), movie(1920, 1080))).toEqual([1080, 1080]);
  expect(size(pic(0, "4:5", "crop"), movie(1920, 1080))).toEqual([864, 1080]);
});

it("เติมขอบเห็นภาพครบ", () => {
  expect(size(pic(1080, "9:16", "pad"), movie(1920, 1080))).toEqual([1080, 1920]);
  expect(size(pic(1080, "9:16", "blur"), movie(1920, 1080))).toEqual([1080, 1920]);
});

it("จุดภาพไม่จัตุรัสกับวิดีโอหมุนนับตามที่เห็นบนจอ", () => {
  expect(size(pic(0), movie(720, 480, "32:27"))).toEqual([720, 480]);
  expect(size(pic(360), movie(720, 480, "32:27"))).toEqual([640, 360]);
  expect(size(pic(0), movie(1920, 1080, "1:1", -90))).toEqual([1080, 1920]);
  expect(size(pic(720), movie(1920, 1080, "1:1", -90))).toEqual([720, 1280]);
});

it("ด้านเลขคี่เสียหนึ่งจุดเฉพาะสีครึ่งความละเอียด", () => {
  expect(size(pic(0), movie(853, 480))).toEqual([852, 480]);
  expect(size(pic(0), movie(853, 480), "444")).toEqual([853, 480]);
});

it("บอกเหตุเมื่อขนาดไม่เท่าที่ตั้งหรือไม่เท่าต้นฉบับ", () => {
  const why = (p: ReturnType<typeof pic>, v: ReturnType<typeof movie>) => sizeWhy(p, v, "420");
  expect(why(pic(0), movie(1920, 1080))).toBe("");
  expect(why(pic(720), movie(1920, 1080))).toBe("ย่อด้านสั้นเหลือ 720");
  expect(why(pic(1080), movie(1280, 720))).toBe("ต้นฉบับเล็กกว่า 1080 จึงไม่ขยายภาพ");
  expect(why(pic(1080, "9:16", "crop"), movie(1920, 1080))).toBe("ตัดภาพให้เป็น 9:16 และไม่ขยายภาพให้ถึง 1080");
  expect(why(pic(1080, "9:16", "crop"), movie(3840, 2160))).toBe("ตัดภาพให้เป็น 9:16");
});

/* ---------- ตัดขอบ หมุน ขยาย เติมขอบ (BUGS ข้อ 1074) ---------- */
const tuned = (o: Partial<PictureFilters>, short = 0, aspect = "", aspectFit = "") => ({
  ...pic(short, aspect, aspectFit),
  filters: { ...FILTERS_OFF, ...o },
});
const edges = (top: number, bottom: number, left: number, right: number): Edges => ({ top, bottom, left, right });

it("ตัดขอบก่อนย่อ ขอบนับบนภาพต้นฉบับ", () => {
  const bars = edges(138, 134, 6, 10);
  expect(outSize(pic(0), movie(1920, 1080), "420", bars)).toEqual({ w: 1904, h: 808 });
  expect(outSize(pic(404), movie(1920, 1080), "420", bars)).toEqual({ w: 952, h: 404 });
  expect(outSize(pic(0), movie(720, 480, "32:27"), "420", edges(0, 0, 8, 8))).toEqual({ w: 704, h: 480 });
});

it("หมุนหลังตัด ด้านสลับกัน", () => {
  expect(outSize(tuned({ rotate: 90 }), movie(1920, 1080), "420", edges(140, 140, 0, 0))).toEqual({ w: 800, h: 1920 });
  expect(outSize(tuned({ rotate: 180 }), movie(1920, 1080), "420")).toEqual({ w: 1920, h: 1080 });
});

it("ขยายเมื่อติ๊กเท่านั้น", () => {
  expect(outSize(pic(1080), movie(1280, 720), "420")).toEqual({ w: 1280, h: 720 });
  expect(outSize(tuned({ enlarge: true }, 1080), movie(1280, 720), "420")).toEqual({ w: 1920, h: 1080 });
  expect(outSize(tuned({ enlarge: true }), movie(1280, 720), "420")).toEqual({ w: 1280, h: 720 });
});

it("เติมขอบเองบวกท้ายสุด", () => {
  expect(outSize(tuned({ pad: edges(20, 20, 0, 40) }, 720), movie(1920, 1080), "420")).toEqual({ w: 1320, h: 760 });
});

it("ครอปแนวตั้งเอาส่วนที่เลือก", () => {
  const at = (aspectX: number) => layoutOf(tuned({ aspectX }, 1080, "9:16", "crop"), movie(1920, 1080), "420").view.x;
  expect([at(0), at(0.5), at(0.8), at(1)]).toEqual([0, 657, 1052, 1314]);
});

it("ภาพสูงทำเป็นแนวนอน เลือกส่วนบนหรือล่างแทน", () => {
  const at = (aspectX: number) => layoutOf(tuned({ aspectX }, 0, "16:9", "crop"), movie(1080, 1920), "420");
  expect(at(0)).toMatchObject({ along: "y", view: { x: 0, y: 0, w: 1080, h: 606 }, out: { w: 1080, h: 606 } });
  expect(at(1).view.y).toBe(1314);
});

it("บอกเหตุครบเมื่อทำหลายอย่าง", () => {
  const why = (p: ReturnType<typeof tuned>, crop: Edges | null = null) => sizeWhy(p, movie(1920, 1080), "420", crop);
  expect(why(tuned({}), edges(140, 140, 0, 0))).toBe("ตัดขอบ");
  expect(why(tuned({ rotate: 90 }, 720), edges(100, 100, 0, 0))).toBe("ตัดขอบ หมุน 90° และย่อด้านสั้นเหลือ 720");
  expect(why(tuned({ enlarge: true }, 2160))).toBe("ขยายด้านสั้นเป็น 2160");
});
