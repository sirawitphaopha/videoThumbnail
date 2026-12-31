// เทสหน้าติดแท็กกับหน้าดูหนังเปิดคนละเรื่อง ไม่ทับกัน (BUGS ข้อ 1474)
import { beforeEach, expect, it, vi } from "vitest";
import { vidApi } from "./api";
import { getWatch, leaveGallery, pickRange, setWatch, sitAt, watchHolds, watchOpen } from "./watchJob";

beforeEach(() => {
  vi.spyOn(vidApi, "table").mockReturnValue(new Promise(() => {}));
  sitAt("watch");
});

it("ติดแท็กเรื่องอื่นแล้วกลับไปดูหนัง ยังเป็นเรื่องเดิม เวลาเดิม ช่วงเดิม", () => {
  watchOpen("ดู.mkv", "1", 5000);
  pickRange({ a: 10, b: 20 });
  setWatch({ posMs: 9000, playing: true });
  sitAt("tagging");
  expect(getWatch().movie).toBeNull();
  watchOpen("แท็ก.mkv", "2", 1000);
  expect([watchHolds("ดู.mkv"), watchHolds("แท็ก.mkv"), watchHolds("อื่น.mkv")]).toEqual([true, true, false]);
  sitAt("watch");
  expect(getWatch()).toMatchObject({
    movie: "ดู.mkv",
    posMs: 9000,
    startMs: 9000,
    playing: false,
    picked: { a: 10, b: 20 },
  });
  sitAt("tagging");
  expect(getWatch()).toMatchObject({ movie: "แท็ก.mkv", posMs: 1000 });
});

it("ความดังใช้ร่วมกันทุกหน้า", () => {
  setWatch({ volume: 40 });
  sitAt("tagging");
  expect(getWatch().volume).toBe(40);
});

it("ขยายดูฉากในคลังภาพ ไม่ทับหนังของหน้าดูหนัง ไม่จำว่าดูถึงไหน ไม่ขึ้นรายการเปิดล่าสุด (BUGS ข้อ 1480)", () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
  });
  watchOpen("ดู.mkv", "1", 5000, false, true);
  const seen = localStorage.getItem("watch-recent");
  sitAt("gallery");
  watchOpen("ฉาก.mkv", "3", 7000, true, true);
  setWatch({ posMs: 60_000, dur: 1000 });
  leaveGallery();
  expect(getWatch()).toMatchObject({ movie: "ดู.mkv", posMs: 5000 });
  expect(localStorage.getItem("watch-recent")).toBe(seen);
  expect(localStorage.getItem("movieShelf.watchResume") ?? "").not.toContain("ฉาก.mkv");
  expect(watchHolds("ฉาก.mkv")).toBe(false);
  sitAt("tagging");
  leaveGallery();
  expect(getWatch().movie).not.toBe("ดู.mkv");
  vi.unstubAllGlobals();
});
