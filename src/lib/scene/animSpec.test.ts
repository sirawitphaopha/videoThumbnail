/* ค่าของภาพเคลื่อนไหว เพดาน เฟรมเรต จำนวนเฟรม และการจำค่าต่อชนิด (BUGS ข้อ 1113) */
import { beforeEach, describe, expect, it } from "vitest";
import type { AnimKind, AnimSpec } from "../api/anim";
import { FILTERS_OFF } from "../encode/filtersOff";
import {
  byPalette,
  evenRate,
  firstFiles,
  firstLook,
  firstName,
  fitted,
  framesOf,
  heightOf,
  loadAnim,
  offOf,
  parted,
  rangeCap,
  rateOf,
  rhythmOf,
  saveAnim,
  secondsOf,
  tooLong,
  widthCap,
  type Film,
} from "./animSpec";

const film = (width = 1920, height = 1080, fps = 24, sar = "1:1"): Film => ({
  fps,
  shape: { width, height, sar, rotation: 0 },
});
const spec = (kind: AnimKind = "gif", patch: Partial<AnimSpec> = {}): AnimSpec => ({
  kind,
  ...firstLook(10, 30),
  ...firstFiles()[kind],
  ...patch,
});

describe("ค่าตั้งต้น", () => {
  it("GIF ครึ่งหนึ่งของหนัง WebP กับ AVIF เท่าหนัง กว้าง 640 วนตลอด", () => {
    expect([spec().fps.mode, spec("webp").fps.mode, spec("avif").fps.mode]).toEqual(["half", "same", "same"]);
    expect([spec().width, spec().loop, spec().burn]).toEqual([640, 0, null]);
  });
  it("หนังเล็กกว่า 640 ใช้เท่าหนัง ค่าที่จำไว้ไม่เปลี่ยน", () => {
    const s = spec();
    expect(fitted(s, film(480, 270)).width).toBe(480);
    expect(s.width).toBe(640);
  });
});

describe("เพดานความกว้าง", () => {
  it("ไม่เกินต้นฉบับ เปิดขยายแล้วชนเพดานของนามสกุล", () => {
    const big = spec("webp", { picture: { ...spec().picture, filters: { ...FILTERS_OFF, enlarge: true } } });
    expect(widthCap(spec("webp"), film())).toEqual({ most: 1920, by: "film" });
    expect(widthCap(big, film())).toEqual({ most: 16383, by: "side" });
  });
  it("ภาพแนวตั้งชนที่ความสูง", () => {
    const tall = spec("webp", { picture: { ...spec().picture, filters: { ...FILTERS_OFF, enlarge: true } } });
    expect(widthCap(tall, film(1080, 1920)).most).toBe(Math.floor((16383 * 1080) / 1920));
  });
  it("ตัดขอบแล้วเพดานแคบลงตาม · จุดภาพไม่เป็นจัตุรัสยืดแล้ว", () => {
    expect(widthCap(spec("gif", { crop: { top: 0, bottom: 0, left: 240, right: 240 } }), film()).most).toBe(1440);
    expect(widthCap(spec(), film(720, 480, 24, "32:27")).most).toBe(853);
  });
  it("ความสูงตามสัดส่วน", () => {
    expect(heightOf(spec(), film())).toBe(360);
    expect(heightOf(spec("gif", { width: 480 }), film(1920, 804))).toBe(201);
  });
});

describe("เฟรมเรต", () => {
  it("หนัง 60 กับ 120 ทำ GIF ได้ไม่เกิน 50 และหารหนังลงตัว", () => {
    expect(evenRate("gif", 60)).toBe(30);
    expect(evenRate("gif", 120)).toBe(40);
    expect(evenRate("gif", 25)).toBe(25);
    expect(fitted(spec("gif", { fps: { mode: "half", value: 0 } }), film(1920, 1080, 120)).fps).toEqual({
      mode: "own",
      value: 40,
    });
  });
  it("พิมพ์เองเกินเพดานได้เท่าเพดาน ไม่หารให้", () => {
    expect(fitted(spec("gif", { fps: { mode: "own", value: 90 } }), film()).fps).toEqual({ mode: "own", value: 50 });
  });
  it("เว้นเฟรมเท่ากันไหม หรือเกินหนังจนเป็นเฟรมซ้ำ", () => {
    expect([rhythmOf(12, 24), rhythmOf(11.988, 23.976), rhythmOf(24, 24)]).toEqual(["even", "even", "even"]);
    expect([rhythmOf(10, 24), rhythmOf(20, 24)]).toEqual(["uneven", "uneven"]);
    expect([rhythmOf(50, 24), rhythmOf(48, 24)]).toEqual(["repeat", "repeat"]);
  });
});

describe("จำนวนเฟรมกับความยาว", () => {
  it("ยี่สิบวินาทีที่สิบสองเฟรม", () => {
    expect([framesOf(spec(), 24), secondsOf(spec(), 24), rateOf(spec(), 24)]).toEqual([240, 20, 12]);
  });
  it("ไปแล้วกลับไม่ซ้ำเฟรมปลาย เร่งสองเท่าเหลือครึ่ง", () => {
    expect(framesOf(spec("gif", { play: "bounce" }), 24)).toBe(478);
    expect(framesOf(spec("gif", { speed: 2 }), 24)).toBe(120);
  });
  it("เฟรมเดียวก็ยังได้หนึ่งเฟรม", () => {
    expect(framesOf(spec("gif", { from: 1, to: 1 + 1 / 24, play: "bounce" }), 24)).toBe(1);
  });
  it("เพดานหกสิบวินาทีนับที่ไฟล์ซึ่งได้", () => {
    expect(tooLong(spec("gif", { from: 0, to: 60 }))).toBeNull();
    expect(tooLong(spec("gif", { from: 0, to: 75 }))).toContain("60");
    expect(tooLong(spec("gif", { from: 0, to: 75, speed: 2 }))).toBeNull();
    expect(tooLong(spec("gif", { from: 0, to: 40, play: "bounce" }))).toContain("80.0");
    expect(rangeCap({ speed: 0.5, play: "bounce" })).toBe(15);
  });
});

describe("ช่องที่ใช้ไม่ได้", () => {
  it("แต่ละชนิดบอกครบทุกช่องที่ไม่มี", () => {
    expect(Object.keys(offOf(spec())).sort()).toEqual(["bits", "lossless"]);
    expect(Object.keys(offOf(spec("webp"))).sort()).toEqual(["bits", "colors", "dither", "lossy", "motion"]);
    expect(Object.keys(offOf(spec("avif"))).sort()).toEqual(["colors", "dither", "lossless", "lossy", "motion"]);
  });
  it("กำหนดสีเองแล้วค่าของ gifski ไม่มีผล", () => {
    expect(byPalette(spec())).toBe(false);
    for (const patch of [{ colors: 64 }, { dither: "bayer" }]) {
      expect(byPalette(spec("gif", patch))).toBe(true);
      expect(Object.keys(offOf(spec("gif", patch)))).toEqual(expect.arrayContaining(["quality", "motion", "lossy"]));
    }
    expect(byPalette(spec("webp", { colors: 64 }))).toBe(false);
  });
});

describe("จำค่าต่อชนิด", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    Object.assign(globalThis, {
      localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) },
    });
  });
  it("จำแยกชนิด เปิดใหม่ได้ชนิดล่าสุด", () => {
    const files = firstFiles();
    files.gif.width = 480;
    saveAnim("webp", files);
    expect([loadAnim().kind, loadAnim().files.gif.width, loadAnim().files.webp.width]).toEqual(["webp", 480, 640]);
  });
  it("ของที่จำไว้พังหรือขาดช่อง ใช้ค่าตั้งต้นแทน", () => {
    localStorage.setItem("ms.anim", "{");
    expect(loadAnim()).toEqual({ kind: "gif", files: firstFiles() });
    localStorage.setItem("ms.anim", JSON.stringify({ kind: "mp4", files: { gif: { width: 300 } } }));
    expect(loadAnim().kind).toBe("gif");
    expect(loadAnim().files.gif).toEqual({ ...firstFiles().gif, width: 300 });
  });
  it("แยกค่าของไฟล์กับค่าของภาพ", () => {
    expect(parted({ width: 300, speed: 2, crop: null })).toEqual({
      file: { width: 300 },
      look: { speed: 2, crop: null },
    });
  });
});

it("ชื่อไฟล์ใช้เครื่องหมายที่ Windows รับ", () => {
  expect(firstName("ดาวเหนือ (2023)", 3725.4, "จบ? 1/2.")).toBe("ดาวเหนือ (2023) 01-02-05 จบ 1 2");
  expect(firstName("ดาวเหนือ", 10, "")).toBe("ดาวเหนือ 00-00-10");
  // ชื่อเรื่องยาวเป็นทั้งโฟลเดอร์และชื่อไฟล์ ย่อชื่อเรื่องให้พอดี เวลากับชื่อฉากอยู่ครบ (BUGS ข้อ 1375)
  const long = "ABC-123 " + "ชื่อเรื่องยาวมาก ".repeat(9).trim(),
    dir = `D:\\ภาพ\\${long}`,
    short = firstName(long, 3725, "จบ", dir);
  expect(short.startsWith("ABC-123 ")).toBe(true);
  expect(short.endsWith(" 01-02-05 จบ")).toBe(true);
  expect(`${dir}\\${short}.partial-none`.length).toBeLessThanOrEqual(259);
  expect(firstName(long, 3725, "จบ")).toContain(long);
  expect(firstName("ก".repeat(40), 1, "", "x".repeat(400))).toBe("ก".repeat(12) + " 00-00-01");
});
