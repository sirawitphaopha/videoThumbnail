import { expect, it } from "vitest";
import type { LightPoint } from "./api/dynamic";
import { axisOf, hasLight, nitsText, pq, sceneAt, stepPath } from "./light";

const point = (at: number, max: number, avg = max / 2): LightPoint => ({ at, max, avg, min: 0 });

it("มาตรา PQ ตรงกับเลขในมาตรฐาน", () => {
  // ค่าอ้างอิง SMPTE ST 2084 · 100 nits คือ 0.5081 · 1000 คือ 0.7518
  expect(pq(100)).toBeCloseTo(0.5081, 4);
  expect(pq(1000)).toBeCloseTo(0.7518, 4);
  expect(pq(10000)).toBeCloseTo(1, 6);
  expect(pq(0)).toBeLessThan(1e-6);
  expect(pq(20000)).toBeCloseTo(1, 6);
});

it("ขอบบนพอดีกับเรื่อง และตัวเลขบนแกนไม่ทับกัน", () => {
  for (const [peak, top] of [
    [80, 100],
    [600, 1000],
    [1000, 1000],
    [1023, 2000],
    [9000, 10000],
  ] as const) {
    const a = axisOf(peak);
    expect(a.top).toBe(top);
    expect(a.ticks[0]).toBe(top);
    expect(a.y(top)).toBeCloseTo(0, 6);
    const ys = a.ticks.map(a.y);
    ys.slice(1).forEach((y, i) => expect(y - ys[i]!).toBeGreaterThanOrEqual(0.13));
  }
});

it("เส้นเป็นขั้นบันได ลากจนสุดเรื่อง", () => {
  const d = stepPath([point(0, 1000), point(50, 100)], "max", axisOf(1000), 100, 1000, 100);
  expect(d).toMatch(/^M0\.0 0\.0H500\.0V32\.\dH1000$/);
  expect(stepPath([], "max", axisOf(1), 100, 1000, 100)).toBe("");
});

it("ชี้ตรงไหนได้ฉากที่คลุมเวลานั้น", () => {
  const all = [point(0, 1), point(10, 2), point(20, 3)];
  expect([-5, 0, 9.9, 10, 19, 500].map((t) => sceneAt(all, t)!.max)).toEqual([1, 1, 1, 2, 2, 3]);
  expect(sceneAt([], 5)).toBeNull();
});

it("เลขอ่านง่ายทั้งฉากมืดและสว่าง", () => {
  expect([0, 0.005, 0.25, 9.96, 48.4, 1023.4].map(nitsText)).toEqual([
    "0.0 nits",
    "0.005 nits",
    "0.3 nits",
    "10.0 nits",
    "48 nits",
    "1,023 nits",
  ]);
});

it("รู้จากข้อความของ MediaInfo", () => {
  const of = (v: string) => hasLight([["HDR format", v]]);
  expect(of("Dolby Vision, Version 1.0, Profile 8.1, dvhe.08.06, BL+RPU, HDR10 compatible")).toBe(true);
  expect(of("SMPTE ST 2094 App 4, Version HDR10+ Profile B, HDR10+ Profile B compatible")).toBe(true);
  expect(of("SMPTE ST 2086, HDR10 compatible")).toBe(false);
  expect(hasLight([["Format", "HEVC"]])).toBe(false);
});
