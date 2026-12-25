import { expect, test } from "vitest";
import type { TagSpan } from "../api";
import { rowsOf, scenesOf, sectionsOf } from "./mapCalc";
import { coverOf, marksOf, spanCells } from "./mapBars";

const span = (id: string, from: number, to: number, kind: TagSpan["kind"] = "pose"): TagSpan => ({
    id,
    kind,
    name: kind === "pose" ? "Cowgirl/Leaning Cowgirl" : "Kiss",
    from,
    to,
    frames: [from * 24, to * 24 - 1],
    liked: false,
    cast: [],
  }),
  // ช่องละ 20 วินาที แถวละห้าช่อง · แถวแรกเป็นหัว
  rows = rowsOf(sectionsOf({ wide: 20, focus: null }, scenesOf(null, 200)), 5);

test("แถบสีคลุมเฉพาะส่วนที่ช่วงอยู่ ชื่อขึ้นช่องแรกช่องเดียว", () => {
  const got = marksOf(rows[1]!, [span("ก", 30, 60)])!;
  expect(got.map((c) => c?.bits.map((b) => [b.left, b.wide]) ?? null)).toEqual([
    null,
    [[0.5, 0.5]],
    [[0, 1]],
    null,
    null,
  ]);
  expect(got.map((c) => c?.name?.text ?? null)).toEqual([null, "Cowgirl", null, null, null]);
});
test("ช่วงสั้นมากยังเห็นเป็นขีดและไม่ล้นช่อง · การกระทำไม่มีชื่อ", () => {
  const [bit] = marksOf(rows[1]!, [span("ก", 19.99, 20)])![0]!.bits;
  expect(bit!.left + bit!.wide).toBeLessThanOrEqual(1);
  const act = marksOf(rows[1]!, [span("ข", 0, 10, "act")])![0]!;
  expect([act.name, act.bits[0]!.color]).toEqual([null, null]);
});
test("แถวที่ไม่มีช่วงกับหัวซีนไม่ต้องวาดอะไร", () => {
  expect(marksOf(rows[2]!, [span("ก", 30, 60)])).toBeNull();
  expect(marksOf(rows[0]!, [span("ก", 0, 200)])).toBeNull();
});
test("ช่วงที่เลือกข้ามแถว บอกช่องแรกถึงช่องสุดท้ายของแต่ละแถว ขอบพอดีไม่เกินช่อง", () => {
  const r = { from: 40, to: 140 };
  expect(coverOf(rows[1]!, r)).toEqual([2, 4]);
  expect(coverOf(rows[2]!, r)).toEqual([0, 1]);
  expect(coverOf(rows[1]!, { from: 100, to: 120 })).toBeNull();
});
test("ลากย้อนได้ช่วงเดียวกับลากไปข้างหน้า", () => {
  const x = { from: 20, to: 40 },
    y = { from: 100, to: 120 };
  expect(spanCells(x, y)).toEqual({ from: 20, to: 120 });
  expect(spanCells(y, x)).toEqual({ from: 20, to: 120 });
});
