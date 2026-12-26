import { expect, test } from "vitest";
import type { Disc, DiscTitle } from "../api/disc";
import { discName, langsText, namesOf, picksOf } from "./disc";

const title = (id: number, minutes: number): DiscTitle => ({
  id,
  seconds: minutes * 60,
  chapters: 0,
  size: 0,
  width: 1920,
  height: 1080,
  audio: [],
  subs: [],
});
const disc = (...titles: DiscTitle[]): Disc => ({ kind: "bluray", name: "", titles, short: 0, broken: 0, over: 0 });

test("แผ่นหนังเลือกเรื่องยาวสุดเรื่องเดียว แม้มีรายการเล่นยาวใกล้กัน", () => {
  expect(picksOf(disc(title(800, 120), title(801, 119), title(802, 118), title(5, 20)))).toEqual([800]);
  expect(picksOf(disc())).toEqual([]);
});
test("แผ่นซีรีส์เลือกทุกตอนเรียงตามเลขในแผ่น", () => {
  expect(picksOf(disc(title(4, 25), title(2, 24), title(3, 24), title(9, 5)))).toEqual([2, 3, 4]);
});
test("หลายตอนต่อเลขท้ายชื่อ เรื่องเดียวใช้ชื่อเปล่า", () => {
  expect(namesOf("ก", [8])).toEqual(["ก"]);
  expect(namesOf("ก", [2, 3])).toEqual(["ก 01", "ก 02"]);
});
test("ชื่อแผ่นอ่านออก และภาษาไม่ซ้ำ", () => {
  expect(discName("SOME_MOVIE  DISC1")).toBe("SOME MOVIE DISC1");
  expect(discName("__")).toBe("หนังจากแผ่น");
  const track = (lang: string) => ({ codec: "AC-3", lang });
  expect(langsText([track("eng"), track("eng"), track("")]).split(", ")).toHaveLength(2);
});
