import { expect, test } from "vitest";
import type { TagBody, TagSpan } from "../api";
import { changeHere, refitSpans } from "./refit";

const span = (id: string, from: number, to: number, rate: number): TagSpan => ({
  id,
  kind: "pose",
  name: "Cowgirl",
  from,
  to,
  frames: [Math.round(from * rate), Math.round(to * rate) - 1],
  liked: false,
  cast: [],
});
const at60 = (sec: number) => Math.round(sec * 60);

test("ติดจากไฟล์ 30 เฟรม เปิดไฟล์ 60 เฟรม ช่วงอยู่เวลาเดิมและยังติดกัน", () => {
  const [a, b] = refitSpans([span("a", 10, 20, 30), span("b", 20, 25, 30)], at60);
  expect([a!.frames, b!.frames]).toEqual([
    [600, 1199],
    [1200, 1499],
  ]);
});

test("ไฟล์เดิมได้ก้อนเดิม ปัดเศษหนึ่งเฟรมไม่แตะ", () => {
  const spans = [span("a", 10, 20, 60)];
  expect(refitSpans(spans, at60)).toBe(spans);
  expect(refitSpans(spans, (sec) => at60(sec) + 1)).toBe(spans);
});

test("เปิดดูเฉย ๆ ไม่นับว่าแก้ แก้แล้วได้เลขเฟรมของไฟล์ที่เปิด", () => {
  const now: TagBody = { spans: [span("a", 10, 20, 30)], pins: [], cuts: null, done: false };
  expect(changeHere(now, at60, (here) => here)).toBe(now);
  const next = changeHere(now, at60, (here) => ({ ...here, done: true }));
  expect(next.done && next.spans[0]!.frames).toEqual([600, 1199]);
});
