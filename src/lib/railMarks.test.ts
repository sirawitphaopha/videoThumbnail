import { describe, expect, it } from "vitest";
import { railMarks, type RailDay } from "./railMarks";

const run = (days: [string, number][], h = 1000) =>
  railMarks(
    days.map(([day, at]): RailDay => ({ day, at })),
    h,
  );

describe("แถบปีข้างคลัง (BUGS ข้อ 1024.1)", () => {
  it("ปีละหนึ่งเลข เดือนที่เหลือเป็นจุด วันที่สองของเดือนเดียวกันไม่ขึ้นซ้ำ", () => {
    const r = run([
      ["2026-12-07", 0],
      ["2026-11-20", 0.2],
      ["2026-11-03", 0.3],
      ["2025-01-01", 0.6],
    ]);
    expect(r.map((x) => x.year ?? x.key)).toEqual(["2026", "2026-11", "2025"]);
  });
  it("หลายปีกองอยู่ล่างสุด เลขไม่ทับกันและไม่ล้นแถบ", () => {
    const r = run([
      ["2026-01-01", 0],
      ["2025-01-01", 0.99],
      ["2024-01-01", 1],
      ["2023-01-01", 1],
      ["2022-01-01", 1],
    ]);
    const y = r.map((x) => x.y);
    expect(y.at(-1)).toBeLessThanOrEqual(1000);
    expect(y.slice(1).every((v, i) => v - (y[i] ?? 0) >= 22)).toBe(true);
  });
  it("จุดที่ชนเลขปีหรือจุดก่อนหน้าไม่ขึ้น", () => {
    const r = run([
      ["2026-12-01", 0],
      ["2026-11-01", 0.005],
      ["2026-10-01", 0.1],
      ["2026-09-01", 0.103],
    ]);
    expect(r.map((x) => x.key)).toEqual(["2026", "2026-10"]);
  });
  it("เรื่องที่ไม่มีวันไม่ขึ้นบนแถบ", () => expect(run([["", 0.5]])).toEqual([]));
});
