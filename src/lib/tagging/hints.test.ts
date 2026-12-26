import { describe, expect, it } from "vitest";
import type { FilmHints, HintSpan, TagBody, TagPin, TagSpan } from "../api";
import { gradeOf, openHints, openMarks, roomFor, takeHints } from "./hints";

const hint = (id: string, name: string, from: number, to: number, kind: "pose" | "act" = "pose") =>
    ({ id, kind, name, from, to, sure: 0.8, unsure: false }) as HintSpan,
  span = (name: string, from: number, to: number, kind: "pose" | "act" = "pose") =>
    ({ id: name + from, kind, name, from, to, frames: [from * 10, to * 10 - 1] }) as TagSpan,
  hints = (spans: HintSpan[], gone: string[] = []) => ({ spans, gone }) as unknown as FilmHints;

describe("ช่วงที่ AI แนะนำ", () => {
  it("ที่กดทิ้งแล้วกับที่ติดเองไว้แล้วไม่ขึ้น", () => {
    const all = hints(
      [hint("a", "Cowgirl", 0, 100), hint("b", "Lotus", 100, 200), hint("c", "Missionary", 200, 300)],
      ["b"],
    );
    expect(openHints(all, []).map((h) => h.id)).toEqual(["a", "c"]);
    expect(openHints(all, [span("Doggy Style", 0, 70)]).map((h) => h.id)).toEqual(["c"]);
    expect(openHints(all, [span("Doggy Style", 0, 40)]).map((h) => h.id)).toEqual(["a", "c"]);
    expect(openHints(null, [])).toEqual([]);
  });
  it("การกระทำเทียบเฉพาะการกระทำเดียวกัน", () => {
    const all = hints([hint("a", "Blowjob", 0, 100, "act")]);
    expect(openHints(all, [span("Cowgirl", 0, 100), span("Kiss", 0, 100, "act")])).toHaveLength(1);
    expect(openHints(all, [span("Blowjob", 0, 90, "act")])).toHaveLength(0);
  });
  it("รับแล้วไม่ทับท่าที่ติดเอง ใช้ที่ว่างช่วงยาวสุด", () => {
    const mine = [span("Lotus", 20, 30), span("Lotus", 90, 120)];
    expect(roomFor("pose", { a: 0, b: 1000 }, mine, 10)).toEqual({ a: 300, b: 900 });
    expect(roomFor("pose", { a: 210, b: 290 }, mine, 10)).toBeNull();
    expect(roomFor("act", { a: 210, b: 290 }, mine, 10)).toEqual({ a: 210, b: 290 });
    expect(roomFor("pose", { a: 0, b: 50 }, [], 10)).toEqual({ a: 0, b: 50 });
  });
  it("ความมั่นใจสามขั้น ไม่ได้ยินคำว่าใส่เป็นแค่เดา", () => {
    const g = (sure: number, unsure = false) => gradeOf({ sure, unsure });
    expect([g(0.7), g(0.4), g(0.39), g(0.9, true)]).toEqual(["good", "fair", "guess", "guess"]);
  });
  it("รับทั้งชุดครั้งเดียว ของเดิมอยู่ครบ เลิกทำแล้วคำแนะนำกลับมา", () => {
    const mine = [span("Lotus", 40, 60)],
      list = [hint("a", "Cowgirl", 0, 100), hint("b", "Missionary", 100, 200)],
      was = { spans: mine, pins: [], cuts: null, done: false } as TagBody,
      at = { frameAt: (t: number) => t * 10, clock: (f: number) => f / 10, cast: [] },
      now = takeHints(was, list, at);
    expect(now.spans.map((s) => [s.name, s.frames])).toEqual([
      ["Cowgirl", [0, 399]],
      ["Lotus", [400, 599]],
      ["Missionary", [1000, 1999]],
    ]);
    expect(openHints(hints(list), now.spans)).toEqual([]);
    expect(openHints(hints(list), was.spans)).toHaveLength(2);
    expect(takeHints(now, list, at).spans).toHaveLength(3);
  });
  it("คำที่ได้ยินใกล้หมุดฉากเสร็จไม่ต้องบอกซ้ำ คำว่าใส่ยังบอก", () => {
    const mark = (id: string, kind: string, at: number) => ({ id, kind, at, text: "", heard: 1 }),
      all = { marks: [mark("a", "in", 100), mark("b", "climax", 110), mark("c", "out", 500)], gone: [] };
    expect(openMarks(all as unknown as FilmHints, [{ at: 105 } as TagPin]).map((m) => m.id)).toEqual(["a", "c"]);
  });
});
