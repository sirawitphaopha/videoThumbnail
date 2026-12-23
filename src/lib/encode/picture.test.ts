/* ขนาดภาพของไฟล์ใหม่ต้องตรงกับฝั่ง Rust (BUGS ข้อ 1069) · ตัวเลขทุกข้อยกจาก src-tauri/src/vencode/filters_tests.rs */
import { expect, it } from "vitest";
import { outSize, sizeWhy } from "./picture";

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
  const why = (p: ReturnType<typeof pic>, v: ReturnType<typeof movie>) => sizeWhy(p, v, outSize(p, v, "420"));
  expect(why(pic(0), movie(1920, 1080))).toBe("");
  expect(why(pic(720), movie(1920, 1080))).toBe("ย่อด้านสั้นเหลือ 720");
  expect(why(pic(1080), movie(1280, 720))).toBe("ต้นฉบับเล็กกว่า 1080 จึงไม่ขยายภาพ");
  expect(why(pic(1080, "9:16", "crop"), movie(1920, 1080))).toBe("ตัดขอบให้เป็น 9:16 และไม่ขยายภาพให้ถึง 1080");
  expect(why(pic(1080, "9:16", "crop"), movie(3840, 2160))).toBe("ตัดขอบให้เป็น 9:16");
});
