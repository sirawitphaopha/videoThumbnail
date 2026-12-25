import { expect, test } from "vitest";
import type { TagBody, TagSpan } from "../api";
import {
  addSpan,
  clearFor,
  dragEdge,
  dropSpan,
  framesIn,
  lanesOf,
  markAt,
  moveSpan,
  partnerOf,
  patchSpan,
  progressOf,
  stepSpan,
  wallsOf,
} from "./spans";

const clock = (f: number) => f / 24,
  COUNT = 10_000;
/** ชื่อช่วงเป็นรหัสด้วย · b ไม่รวมปลาย */
const span = (id: string, a: number, b: number, more: Partial<TagSpan> = {}): TagSpan => ({
  id,
  kind: "pose",
  name: id,
  from: a / 24,
  to: b / 24,
  frames: [a, b - 1],
  liked: false,
  cast: [],
  ...more,
});
const body = (...spans: TagSpan[]): TagBody => ({ spans, pins: [], cuts: null, done: false }),
  look = (spans: readonly TagSpan[]) => spans.map((s) => `${s.name} ${s.frames[0]}-${s.frames[1] + 1}`),
  ids = () => {
    let n = 0;
    return () => `ใหม่${++n}`;
  },
  put = (b: TagBody, a: number, z: number, kind: TagSpan["kind"] = "pose") =>
    addSpan(b, { id: "n", kind, name: "n", cast: [], r: { a, b: z }, clock }, ids());
/** กติกาของ Rust ท่าสองช่วงห้ามใช้เฟรมเดียวกัน รหัสห้ามซ้ำ */
const legal = (spans: readonly TagSpan[]) => {
  const p = spans.filter((s) => s.kind === "pose").sort((x, y) => x.frames[0] - y.frames[0]);
  return (
    p.every((s, i) => s.frames[1] >= s.frames[0] && s.to > s.from && (!i || s.frames[0] > p[i - 1]!.frames[1])) &&
    new Set(spans.map((s) => s.id)).size === spans.length
  );
};

test("ช่วงใหม่ทับท้ายและหัวของช่วงเดิม ช่วงเดิมสั้นลงพอดีขอบ", () => {
  const { body: b, hits } = put(body(span("ก", 0, 100), span("ข", 120, 300)), 80, 200);
  expect(look(b.spans)).toEqual(["ก 0-80", "n 80-200", "ข 200-300"]);
  expect(hits).toEqual([
    { name: "ก", how: "cut" },
    { name: "ข", how: "cut" },
  ]);
  expect(b.spans[0]!.to).toBeCloseTo(80 / 24);
  expect(b.spans[2]!.from).toBeCloseTo(200 / 24);
  expect(legal(b.spans)).toBe(true);
});

test("ช่วงใหม่อยู่กลางช่วงเดิม แบ่งเป็นสองช่วง รหัสไม่ซ้ำ หัวใจกับนักแสดงติดไปทั้งคู่", () => {
  const { body: b, hits } = put(body(span("ก", 0, 300, { liked: true, cast: ["A"] })), 100, 200);
  expect(look(b.spans)).toEqual(["ก 0-100", "n 100-200", "ก 200-300"]);
  expect(hits).toEqual([{ name: "ก", how: "split" }]);
  expect(b.spans[2]).toMatchObject({ id: "ใหม่1", liked: true, cast: ["A"] });
  expect(legal(b.spans)).toBe(true);
});

test("ทับทั้งช่วงเอาออก · แค่ชิดกันไม่ตัด · ท่าไม่ตัดการกระทำ", () => {
  const act = span("ทำ", 100, 200, { kind: "act" }),
    { body: b, hits } = put(body(span("ก", 0, 100), span("ข", 100, 200), act, span("ค", 200, 300)), 100, 200);
  expect(look(b.spans).sort()).toEqual(["n 100-200", "ก 0-100", "ค 200-300", "ทำ 100-200"].sort());
  expect(hits).toEqual([{ name: "ข", how: "gone" }]);
});

test("การกระทำใหม่ไม่ตัดอะไรเลย", () => {
  const old = body(span("ก", 0, 300)),
    { body: b, hits } = put(old, 50, 100, "act");
  expect(look(b.spans)).toEqual(["ก 0-300", "n 50-100"]);
  expect(hits).toEqual([]);
});

test("สุ่มใส่ร้อยช่วง ผ่านกติกาของ Rust ทุกครั้ง", () => {
  let b = body(),
    seed = 7;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n,
    newId = ids();
  for (let i = 0; i < 100; i++) {
    const a = next(900);
    b = addSpan(
      b,
      { id: `s${i}`, kind: "pose", name: `s${i}`, cast: [], r: { a, b: a + 1 + next(200) }, clock },
      newId,
    ).body;
    expect(legal(b.spans)).toBe(true);
  }
});

test("clearFor ไม่ทับใครคืนก้อนเดิม · keep ไม่ถูกตัด", () => {
  const list = [span("ก", 0, 100), span("ข", 200, 300)];
  expect(clearFor(list, { r: { a: 100, b: 200 }, clock, newId: ids() }).spans).toBe(list);
  expect(clearFor(list, { r: { a: 50, b: 80 }, keep: "ก", clock, newId: ids() }).hits).toEqual([]);
});

test("สองท่าติดกันมีรอยต่อเดียว ลากแล้วขยับทั้งคู่ เวลาของขอบอื่นไม่เปลี่ยน", () => {
  const list = [span("ก", 0, 100, { from: 0.001 }), span("ข", 100, 200, { to: 8.4 })];
  expect(partnerOf(list, "ก", "out")?.id).toBe("ข");
  expect(partnerOf(list, "ข", "in")?.id).toBe("ก");
  expect(partnerOf(list, "ข", "out")).toBeNull();
  const out = moveSpan(list, { id: "ก", to: { a: 0, b: 130 }, clock, count: COUNT });
  expect(look(out)).toEqual(["ก 0-130", "ข 130-200"]);
  expect([out[0]!.from, out[0]!.to, out[1]!.from, out[1]!.to]).toEqual([0.001, 130 / 24, 130 / 24, 8.4]);
  expect(look(moveSpan(list, { id: "ข", to: { a: 40, b: 200 }, clock, count: COUNT }))).toEqual(["ก 0-40", "ข 40-200"]);
});

test("ลากรอยต่อไกลแค่ไหน ท่าข้าง ๆ เหลืออย่างน้อยหนึ่งเฟรม", () => {
  const list = [span("ก", 0, 100), span("ข", 100, 200)];
  expect(wallsOf(list, "ก", "out", COUNT)).toEqual([1, 199]);
  expect(look(moveSpan(list, { id: "ก", to: { a: 0, b: 900 }, clock, count: COUNT }))).toEqual([
    "ก 0-199",
    "ข 199-200",
  ]);
  expect(look(moveSpan(list, { id: "ข", to: { a: -5, b: 200 }, clock, count: COUNT }))).toEqual(["ก 0-1", "ข 1-200"]);
});

test("ลากไปชนท่าที่ไม่ติดกัน หยุดที่ขอบของท่านั้น การกระทำไม่ใช่กำแพง", () => {
  const list = [span("ก", 0, 100), span("ทำ", 110, 120, { kind: "act" }), span("ข", 150, 200)];
  expect(wallsOf(list, "ก", "out", COUNT)).toEqual([1, 150]);
  expect(wallsOf(list, "ข", "in", COUNT)).toEqual([100, 199]);
  expect(look(moveSpan(list, { id: "ก", to: { a: 0, b: 180 }, clock, count: COUNT }))[0]).toBe("ก 0-150");
  expect(wallsOf(list, "ทำ", "out", COUNT)).toEqual([111, COUNT]);
  expect(look(moveSpan(list, { id: "ทำ", to: { a: 20, b: 190 }, clock, count: COUNT }))[1]).toBe("ทำ 20-190");
});

test("ปุ่มเริ่มกับจบไม่ลากท่าข้าง ๆ ไปด้วย", () => {
  const list = [span("ก", 0, 100), span("ข", 100, 200)],
    move = (b: number) => look(moveSpan(list, { id: "ก", to: { a: 0, b }, clock, count: COUNT, joint: false }));
  expect(move(60)).toEqual(["ก 0-60", "ข 100-200"]);
  expect(move(150)).toEqual(["ก 0-100", "ข 100-200"]);
});

test("ไม่ได้ขยับจริงคืนก้อนเดิม ไม่บันทึกเปล่า", () => {
  const list = [span("ก", 0, 100)];
  expect(moveSpan(list, { id: "ก", to: { a: 0, b: 100 }, clock, count: COUNT })).toBe(list);
  expect(moveSpan(list, { id: "ไม่มี", to: { a: 0, b: 5 }, clock, count: COUNT })).toBe(list);
});

test("dragEdge อยู่ในกำแพงและในเรื่อง", () => {
  expect(dragEdge({ a: 10, b: 50 }, "out", 90.4, [11, 80], 100)).toEqual({ a: 10, b: 80 });
  expect(dragEdge({ a: 10, b: 50 }, "in", 3.2, [5, 49], 100)).toEqual({ a: 5, b: 50 });
  expect(dragEdge({ a: 10, b: 50 }, "in", 20.6, [5, 49], 100)).toEqual({ a: 21, b: 50 });
});

test("แก้ชื่อ หัวใจ ลบ · ค่าเดิมคืนก้อนเดิม", () => {
  const b = body(span("ก", 0, 10));
  expect(patchSpan(b, "ก", { liked: true }).spans[0]!.liked).toBe(true);
  expect(patchSpan(b, "ก", { liked: false })).toBe(b);
  expect(dropSpan(b, "ก").spans).toEqual([]);
  expect(dropSpan(b, "ไม่มี")).toBe(b);
});

test("ช่วงก่อนหน้าถัดไปอยู่ในชนิดเดียวกัน ไม่ได้เลือกนับจากเฟรมที่เห็น", () => {
  const list = [span("ข", 200, 300), span("ก", 0, 100), span("ทำ", 120, 130, { kind: "act" })];
  expect(stepSpan(list, list[1]!, 0, 1)?.id).toBe("ข");
  expect(stepSpan(list, list[1]!, 0, -1)).toBeNull();
  expect(stepSpan(list, null, 150, 1)?.id).toBe("ข");
  expect(stepSpan(list, null, 150, -1)?.id).toBe("ก");
  expect(stepSpan(list, list[2]!, 0, 1)).toBeNull();
});

test("ปุ่มเริ่มกับจบ ช่วงใหม่ขยายได้ ช่วงที่ติดแล้วแก้ได้เฉพาะในช่วง", () => {
  const at = (range: { a: number; b: number } | null, fixed: boolean, edge: "in" | "out", frame: number, far: number) =>
    markAt({ range, fixed, edge, frame, count: 1000, far });
  expect(at(null, false, "in", 100, 220)).toEqual({ fresh: true, r: { a: 100, b: 220 } });
  expect(at({ a: 100, b: 220 }, false, "out", 499, 0)).toEqual({ fresh: false, r: { a: 100, b: 500 } });
  expect(at({ a: 100, b: 220 }, false, "in", 400, 520)).toEqual({ fresh: true, r: { a: 400, b: 520 } });
  expect(at({ a: 100, b: 220 }, true, "out", 150, 0)).toEqual({ fresh: false, r: { a: 100, b: 151 } });
  expect(at({ a: 100, b: 220 }, true, "out", 499, 380)).toEqual({ fresh: true, r: { a: 380, b: 500 } });
  expect(at(null, false, "in", 999, 1100)).toEqual({ fresh: true, r: { a: 999, b: 1000 } });
  expect(at(null, false, "out", 0, -90)).toEqual({ fresh: true, r: { a: 0, b: 1 } });
});

test("ติดไปแล้วกี่ส่วนนับเฉพาะท่า", () => {
  const list = [span("ก", 0, 240), span("ข", 240, 480), span("ทำ", 0, 480, { kind: "act" })];
  expect(progressOf(list, 40)).toEqual({ share: 0.5, poses: 2, acts: 1 });
  expect(progressOf(list, 0).share).toBe(0);
});

test("การกระทำที่ซ้อนกันอยู่คนละแนว เกินที่มีใช้แนวสุดท้าย", () => {
  const act = (id: string, a: number, b: number) => span(id, a, b, { kind: "act" }),
    { lane, deep } = lanesOf([act("ก", 0, 100), act("ข", 50, 150), act("ค", 60, 70), act("ง", 100, 120)], 2);
  expect(Object.fromEntries(lane)).toEqual({ ก: 0, ข: 1, ค: 1, ง: 0 });
  expect(deep).toBe(2);
});

test("framesIn รวมเฟรมสุดท้าย", () => expect(framesIn(span("ก", 3, 9))).toEqual({ a: 3, b: 9 }));
