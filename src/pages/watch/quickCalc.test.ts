// เทสตัวคิดของปุ่มเลือกฉาก ท่า และเสร็จในแถบล่าง (BUGS ข้อ 1458)
import { expect, it } from "vitest";
import type { SavedScene, TagPin, TagSpan } from "../../lib/api";
import { groupsOf, pinMarks, pinsAt, spotsOf, stepGroup } from "./quickCalc";

const span = (id: string, from: number, to: number, kind: TagSpan["kind"] = "pose") =>
    ({ id, kind, name: "Cowgirl", from, to }) as TagSpan,
  pin = (id: string, at: number, end: number | null = null) => ({ id, who: "female", how: null, at, end }) as TagPin,
  scene = (id: string, from: number, name = "", poses: string[] = []) =>
    ({ id, from, to: from + 5, name, poses }) as SavedScene;

it("รู้ว่ามีหมุดเสร็จตรงภาพที่เห็นไหม", () => {
  expect(pinsAt([pin("ใกล้", 51), pin("ไกล", 60)], 50).map((p) => p.id)).toEqual(["ใกล้"]);
});

it("รวมทุกอย่างเรียงตามเวลา หมุดเสร็จอยู่ตรงเวลาที่ปัก", () => {
  const list = spotsOf(
    {
      scenes: [scene("ฉากไม่มีชื่อ", 300), scene("ฉากมีชื่อ", 5, "ชื่อฉาก")],
      spans: [span("ท่า", 100, 200), span("แท็กอื่น", 1, 2, "act")],
      pins: [pin("หมุด", 150)],
    },
    (p) => `ท่า ${p}`,
  );
  expect(list.map(({ id, name, from }) => [id, name, from])).toEqual([
    ["แท็กอื่น", "Cowgirl", 1],
    ["ฉากมีชื่อ", "ชื่อฉาก", 5],
    ["ท่า", "ท่า Cowgirl", 100],
    ["หมุด", "ผู้หญิงเสร็จ", 150],
    ["ฉากไม่มีชื่อ", "", 300],
  ]);
});

it("ช่วงเดียวกันเก็บหลายอย่าง เป็นแถวเดียว (BUGS ข้อ 1469)", () => {
  const spots = spotsOf(
    { scenes: [scene("ฉาก", 10)], spans: [span("ท่า", 10, 40)], pins: [pin("ช่วง", 10.02, 15), pin("จุด", 10)] },
    String,
  );
  expect(groupsOf(spots).map((g) => g.items.map((s) => s.id))).toEqual([["จุด"], ["ช่วง", "ฉาก"], ["ท่า"]]);
});

it("ไปทีละช่วงที่เก็บไว้ ดูมาแล้วย้อนกลับต้นช่วงก่อน (BUGS ข้อ 1470)", () => {
  const groups = groupsOf(spotsOf({ scenes: [scene("ก", 100), scene("ข", 200)], spans: [], pins: [] }, String)),
    to = (sec: number, dir: 1 | -1) => stepGroup(groups, sec, dir)?.id;
  expect([to(0, 1), to(100, 1), to(200, 1)]).toEqual(["ก", "ข", undefined]);
  expect([to(203, -1), to(200, -1), to(100, -1)]).toEqual(["ข", "ก", undefined]);
});

it("ฉากเสร็จบนเส้นเวลา แถบยาวตามช่วงจริง เวลาเดียวเป็นขีดเล็ก", () => {
  const [span, dot] = pinMarks([pin("ช่วง", 10, 30), pin("จุด", 80)], 0, 100_000, 1000);
  expect([span!.left, span!.width, span!.x]).toEqual([100, 200, 176]);
  expect([dot!.left, dot!.width]).toEqual([800, 3]);
});

it("หมุดที่ชนกันแยกออกข้าง ๆ ไม่เลยปลายเส้น แถบยังอยู่ที่จริง", () => {
  const near = pinMarks([pin("ข", 50.1), pin("ก", 50)], 0, 100_000, 1000);
  expect(near.map((m) => m.pin.id)).toEqual(["ก", "ข"]);
  expect(near[1]!.x - near[0]!.x).toBe(16);
  expect(near[1]!.left).toBeCloseTo(501);
  const end = pinMarks([pin("ก", 99.9), pin("ข", 100)], 0, 100_000, 1000);
  expect(end.map((m) => m.x)).toEqual([968, 984]);
});

it("ช่วงที่มีแต่การกระทำไม่ขึ้นเป็นแถว ช่วงเดียวกับฉากขึ้นเป็นป้าย (BUGS ข้อ 1472)", () => {
  const spots = spotsOf(
    { scenes: [scene("ฉาก", 10)], spans: [span("ก", 10, 15, "act"), span("ข", 50, 60, "act")], pins: [] },
    String,
  );
  expect(groupsOf(spots).map((g) => g.items.map((s) => s.id))).toEqual([["ก", "ฉาก"]]);
});
