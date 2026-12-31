// เทสที่ติดไว้ให้ช่วงหนึ่ง ท่า การกระทำ และเสร็จ (BUGS ข้อ 1472 1473)
import { describe, expect, it } from "vitest";
import type { TagBody } from "../api";
import { actPlan, clearLabels, labelsOn, moveLabels, partPlan, pinPlan, posePlan, type Where } from "./labels";

const EMPTY: TagBody = { spans: [], pins: [], cuts: null, done: false },
  W: Where = { frames: [240, 479], from: 10, to: 20 };
let n = 0;
const newId = () => `i${++n}`,
  maker = (b: TagBody, w = W) => ({ has: labelsOn(b, w), w, cast: [], newId, say: (p: string) => p }),
  pin = (b: TagBody, w = W) =>
    pinPlan(labelsOn(b, w).pins, { who: "female", how: null, at: w.from, frame: w.frames[0], end: w.to }, newId()),
  full = () => {
    let b = posePlan(maker(EMPTY), "Cowgirl").to(EMPTY);
    b = actPlan(maker(b), "Kiss").to(b);
    return pin(b).to(b);
  };

describe("ติดแล้วเอาออก", () => {
  it("ติดได้ทั้งท่า การกระทำ และเสร็จในช่วงเดียว กดซ้ำเอาออกทีละอย่าง", () => {
    let b = full();
    const has = labelsOn(b, W);
    expect([has.pose?.name, has.acts.map((a) => a.name), has.pins.length]).toEqual(["Cowgirl", ["Kiss"], 1]);
    expect(has.pose).toMatchObject({ frames: [240, 479], from: 10, to: 20 });
    b = actPlan(maker(b), "Kiss").to(b);
    b = pin(b).to(b);
    b = posePlan(maker(b), "Cowgirl").to(b);
    expect(b).toEqual(EMPTY);
  });

  it("กดท่าอื่นเปลี่ยนท่าเดิม แบบย่อยกับชนิดกดซ้ำเอาออก", () => {
    let b = posePlan(maker(EMPTY), "Cowgirl").to(EMPTY);
    b = partPlan(maker(b), "form", "Leaning Cowgirl")!.to(b);
    b = partPlan(maker(b), "kind", "Anal")!.to(b);
    expect(b.spans[0]!.name).toBe("Cowgirl/Leaning Cowgirl/Anal");
    b = partPlan(maker(b), "form", "Leaning Cowgirl")!.to(b);
    expect(b.spans[0]!.name).toBe("Cowgirl/Anal");
    b = posePlan(maker(b), "Lotus").to(b);
    expect(b.spans.map((s) => s.name)).toEqual(["Lotus"]);
    expect(partPlan(maker(EMPTY), "kind", "Anal")).toBeNull();
  });
});

it("เลื่อนขอบฉาก ที่ติดไว้เลื่อนตามทุกอย่าง เลื่อนกลับได้เหมือนเดิม", () => {
  const b = full(),
    to: Where = { frames: [200, 500], from: 8.3, to: 20.9 },
    moved = moveLabels(b, W, to, newId);
  expect(labelsOn(moved, W)).toEqual({ pose: null, acts: [], pins: [] });
  const has = labelsOn(moved, to);
  expect([has.pose?.name, has.acts.length, has.pins[0]?.at]).toEqual(["Cowgirl", 1, 8.3]);
  expect(moveLabels(moved, to, W, newId)).toEqual(b);
  expect(moveLabels(EMPTY, W, to, newId)).toBe(EMPTY);
});

it("ลบทั้งช่วง ของช่วงอื่นไม่หาย", () => {
  const other: Where = { frames: [600, 700], from: 25, to: 30 };
  let b = full();
  b = posePlan(maker(b, other), "Lotus").to(b);
  expect(clearLabels(b, W).spans.map((s) => s.name)).toEqual(["Lotus"]);
  expect(clearLabels(b, W).pins).toEqual([]);
});
