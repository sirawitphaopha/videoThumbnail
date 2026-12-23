/* ภาพก่อนกับหลังต้องวางตรงจุดกัน (BUGS ข้อ 1074) */
import { expect, it } from "vitest";
import type { Edges, PictureFilters } from "../../../lib/api";
import { FILTERS_OFF } from "../../../lib/encode/filtersOff";
import { layoutOf } from "../../../lib/encode/picture";
import { cropBox, placeOf, screenOf } from "./stageCalc";

const FHD = { width: 1920, height: 1080, sar: "1:1", rotation: 0 },
  DVD = { width: 720, height: 480, sar: "32:27", rotation: 0 };
const BARS: Edges = { top: 138, bottom: 134, left: 6, right: 10 };
const spec = (f: Partial<PictureFilters> = {}, short = 0, aspect = "", aspectFit = "") => ({
  short,
  aspect,
  aspectFit,
  filters: { ...FILTERS_OFF, ...f },
});
const near = (b: object) =>
  Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(2) : v]));

it("ตัดขอบแล้วย่อ ภาพหลังทาบส่วนที่เหลือของต้นฉบับพอดี", () => {
  const p = placeOf(layoutOf(spec({}, 404), FHD, "420", BARS), false, false);
  expect(p.how).toBe("same");
  expect(near(p.after)).toEqual({ x: 6, y: 138, w: 1904, h: 808 });
  expect(near(p.world)).toEqual({ x: 0, y: 0, w: 1920, h: 1080 });
});

it("จุดภาพของ DVD ยืดเท่ากันทั้งก่อนและหลัง", () => {
  const p = placeOf(layoutOf(spec(), DVD, "420", { ...BARS, top: 0, bottom: 0, left: 8, right: 8 }), false, false);
  expect(near(p.before)).toEqual({ x: 0, y: 0, w: 853.33, h: 480 });
  expect(near(p.after)).toEqual({ x: 9.48, y: 0, w: 834.37, h: 480 });
});

it("เติมขอบให้ได้สัดส่วน เนื้อภาพยังตรงกัน ผืนใหม่เลยขอบต้นฉบับออกไป", () => {
  const l = layoutOf(spec({}, 1080, "9:16", "pad"), FHD, "420"),
    p = placeOf(l, false, false),
    // เนื้อภาพในผืนใหม่สูง 608 จุด ปัดเป็นเลขคู่จาก 607.5
    zoom = 1080 / 608;
  expect(l.inner).toEqual({ w: 1080, h: 608 });
  expect(near(p.after)).toEqual(near({ x: 0, y: (1080 - 1920 * zoom) / 2, w: 1920, h: 1920 * zoom }));
  expect(p.world.h).toBeCloseTo(1920 * zoom);
});

it("ครอปแนวตั้งเอาด้านซ้าย ภาพหลังอยู่ซ้ายสุด", () => {
  const p = placeOf(layoutOf(spec({ aspectX: 0 }, 0, "9:16", "crop"), FHD, "420"), false, false);
  expect(p.after.x).toBe(0);
  expect(p.after.w).toBeCloseTo(606);
});

it("หมุนแล้ววางกลางทั้งคู่ ตอนลากขอบเป็นภาพเล็กในภาพ", () => {
  const l = layoutOf(spec({ rotate: 90 }), FHD, "420");
  expect(placeOf(l, true, false)).toMatchObject({ how: "apart", world: { w: 1920, h: 1080 } });
  const p = placeOf(l, true, true);
  expect(p.how).toBe("inset");
  expect(p.after.x).toBeGreaterThan(0);
  expect(p.after.x + p.after.w).toBeLessThan(1920);
});

it("หมวดตัดขอบเห็นต้นฉบับเต็มเสมอ แม้เติมขอบไว้", () => {
  const p = placeOf(layoutOf(spec({ pad: { top: 90, bottom: 0, left: 0, right: 0 } }), FHD, "420"), false, true);
  expect(p.how).toBe("inset");
  expect(p.world).toEqual({ x: 0, y: 0, w: 1920, h: 1080 });
});

it("เส้นขอบบนจออยู่ตรงจุดภาพของต้นฉบับ ทั้งพอดีช่องและตอนซูม", () => {
  const { full, cut } = layoutOf(spec(), FHD, "420", BARS),
    world = { x: 0, y: 0, w: 1920, h: 1080 };
  expect(cropBox(BARS, full)).toEqual(cut);
  for (const zoom of [
    { k: 1, x: 0, y: 0 },
    { k: 4, x: 120, y: -60 },
  ]) {
    const s = screenOf(world, { w: 830, h: 500 }, zoom),
      all = s.of(world),
      kept = s.of(cropBox(BARS, full));
    expect((kept.y - all.y) / s.scale).toBeCloseTo(138);
    expect((all.x + all.w - kept.x - kept.w) / s.scale).toBeCloseTo(10);
  }
});
