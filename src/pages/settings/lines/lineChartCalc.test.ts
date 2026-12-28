/* เลื่อนกราฟขึ้นลงตอนยืดแนวตั้ง (BUGS ข้อ 1308) */
import { describe, expect, it } from "vitest";
import { layoutChart, MT } from "./lineChartCalc";
import type { LineZoom } from "./useLineZoom";

const pts = [1, 2, 3].map((d) => ({ d: `2026-12-0${d}T10:00`, v: null, vm: 0 as const, s: "" }));
const at = (vz: number, vy: number) =>
  layoutChart({
    pts,
    series: [{ key: "a", name: "a", color: "red", vals: [100, 500, 1000] }],
    total: [100, 500, 1000],
    shape: "area",
    z: { a: 0, b: 2, span: 2, vz, vy } as LineZoom,
    w: 800,
    H: 400,
  });

describe("เลื่อนกราฟขึ้นลง", () => {
  it("ไม่ยืดเห็นฐานถึงยอดเสมอ เลื่อนไม่ได้", () => {
    const l = at(1, 0.8);
    expect(l.low).toBe(0);
    expect(Object.is(l.ticks[0], 0)).toBe(true);
    expect(l.Y(0)).toBeCloseTo(MT + l.ph);
    expect(l.seen(1000)).toBe(true);
  });
  it("ยืดสี่เท่าแล้วเลื่อนสุด เห็นยอดบนสุด ฐานพ้นจอ ไม่เลยขอบบนเดิม", () => {
    const l = at(4, 9);
    expect(l.low + l.top).toBeCloseTo(at(1, 0).top);
    expect(l.seen(1000)).toBe(true);
    expect(l.seen(0)).toBe(false);
  });
  it("เลื่อนครึ่งทาง ตัวเลขบนแกนอยู่ในกรอบทุกตัวและห่างเท่ากัน", () => {
    const l = at(4, 0.41),
      gaps = l.ticks.slice(1).map((t, i) => t - (l.ticks[i] ?? 0));
    expect(l.ticks.length).toBeGreaterThan(2);
    expect(l.ticks.every((t) => l.Y(t) >= MT - 0.01 && l.Y(t) <= MT + l.ph + 0.01)).toBe(true);
    expect(new Set(gaps).size).toBe(1);
  });
});
