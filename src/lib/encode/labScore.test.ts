/* ความหมายของคะแนนกับแกนของกราฟ (แผน encode ชั้น 4.2) */
import { expect, it } from "vitest";
import type { LabCell, Score, ScoreKind } from "../api/lab";
import { linePath, nearPairs, pointAt, scaleOf, scoreName, scoreRemarks, scoreText, scoreWord } from "./labScore";

const score = (kind: ScoreKind, mean: number | null, more: Partial<Score> = {}): Score => ({
  kind,
  mean,
  low1: mean,
  min: mean,
  worst: [],
  frames: 1,
  notes: [],
  why: "",
  ...more,
});
const cell = (value: string, scores: Score[], state: LabCell["state"] = "done"): LabCell => ({
  value,
  state,
  bytes: 0,
  whole: null,
  seconds: 0,
  fps: 0,
  scores,
  shots: [],
  why: "",
});

it("Butteraugli สองตำแหน่ง ไม่งั้นสองระดับได้เลขเท่ากัน · แบบที่ไม่รู้จักยังขึ้นเลขได้", () => {
  expect(scoreText("ssimulacra2", 86.44)).toBe("86.4");
  expect(scoreText("butteraugli", 0.946)).toBe("0.95");
  expect(scoreText("xpsnr", 44.2)).toBe("44.2 dB");
  expect(scoreText("psnr", 40)).toBe("40.0");
  expect([scoreName("butteraugli"), scoreName("psnr")]).toEqual(["Butteraugli", "PSNR"]);
});

it("คำแปลของเลขกลับด้านเมื่อเลขน้อยดีกว่า แบบที่ไม่มีเกณฑ์ไม่เดา", () => {
  expect([95, 86, 75, 40].map((v) => scoreWord("ssimulacra2", v))).toEqual(["ตาแทบแยกไม่ออก", "ดีมาก", "ดี", ""]);
  expect([0.5, 1.5, 2.4].map((v) => scoreWord("butteraugli", v))).toEqual(["ดี", "", "เห็นความต่าง"]);
  expect([96, 91, 82, 60].map((v) => scoreWord("vmaf", v))).toEqual(["ตาแทบแยกไม่ออก", "ดีมาก", "ดี", ""]);
  expect(scoreWord("xpsnr", 48)).toBe("");
});

it("ห่างไม่ถึง 1 ดูเฉพาะแบบที่เต็มร้อย และเฉพาะระดับที่เสร็จแล้ว", () => {
  const s = (v: number) => [score("ssimulacra2", v)];
  expect(nearPairs([cell("20", s(86.5)), cell("21", s(85.8)), cell("24", s(83))])).toEqual({
    kind: "ssimulacra2",
    pairs: [["20", "21"]],
  });
  expect(nearPairs([cell("20", s(86)), cell("22", s(85))])).toBeNull();
  // Butteraugli ทั้งช่วงอยู่ใน 0 ถึง 2 ห่างไม่ถึง 1 ไม่ได้แปลว่าใกล้กัน
  expect(nearPairs([cell("20", [score("butteraugli", 0.9)]), cell("30", [score("butteraugli", 1.7)])])).toBeNull();
  expect(nearPairs([cell("20", s(86)), cell("21", s(85.9), "work")])).toBeNull();
  // วัดแบบหลักไม่ได้ ใช้อีกแบบที่เต็มร้อยแทน
  const both = (v: number) => [score("ssimulacra2", null, { why: "HDR" }), score("vmaf", v)];
  expect(nearPairs([cell("20", both(96)), cell("21", both(95.5))])?.kind).toBe("vmaf");
});

it("เหตุเดียวกันทุกระดับบอกครั้งเดียว ชื่อแบบวัดขึ้นครั้งเดียว", () => {
  const bad = () => [score("vmaf", null, { why: "ช่วงสีไม่เท่ากัน" }), score("ssimulacra2", 80, { notes: ["ย่อต้นฉบับ"] })];
  expect(scoreRemarks([cell("20", bad()), cell("22", bad())])).toEqual([
    { kind: "vmaf", bad: true, text: "VMAF วัดไม่ได้ ช่วงสีไม่เท่ากัน" },
    { kind: "ssimulacra2", bad: false, text: "SSIMULACRA2 ย่อต้นฉบับ" },
  ]);
  const why = "VMAF รุ่นที่แนบมาฝึกกับภาพธรรมดา ยังวัดหนัง HDR ไม่ได้";
  expect(scoreRemarks([cell("20", [score("vmaf", null, { why })])]).map((r) => r.text)).toEqual([why]);
});

it("ขอบบนคือเหมือนต้นฉบับกว่าเสมอ จุดทุกจุดอยู่ในกรอบ", () => {
  const cases: [ScoreKind, number[]][] = [
    ["ssimulacra2", [95, 62]],
    ["ssimulacra2", [100, 100]],
    ["ssimulacra2", [40, -12]],
    ["vmaf", [99.9, 97]],
    ["xpsnr", [44, 38]],
    ["butteraugli", [0.4, 3.1]],
  ];
  for (const [kind, values] of cases) {
    const scale = scaleOf(
        kind,
        values.map((v, i) => [i, v]),
      ),
      [better, worse] = values;
    expect(scale.y(better!), kind).toBeLessThanOrEqual(scale.y(worse!));
    for (const v of values) {
      expect(scale.y(v), `${kind} ${v}`).toBeGreaterThanOrEqual(0);
      expect(scale.y(v), `${kind} ${v}`).toBeLessThanOrEqual(1);
    }
    expect(scale.ticks.length, kind).toBeGreaterThan(0);
    for (const t of scale.ticks) expect(scale.y(t.value), `${kind} ${t.text}`).toBeLessThan(1);
  }
  expect(
    scaleOf("ssimulacra2", [
      [0, 95],
      [1, 62],
    ]).ticks.map((t) => t.text),
  ).toEqual(["90 ตาแทบแยกไม่ออก", "85 ดีมาก", "70 ดี"]);
});

it("เส้นเริ่มขอบซ้ายจบขอบขวา แม้ช่วงที่วัดไม่ได้เริ่มที่วินาทีศูนย์", () => {
  const points: [number, number][] = [
    [30, 100],
    [40, 95],
  ];
  expect(linePath(points, scaleOf("ssimulacra2", points), 1000, 100)).toMatch(/^M0\.0 0\.0L1000\.0 /);
  expect(linePath([], scaleOf("vmaf", [[0, 90]]), 10, 10)).toBe("");
});

it("หาจุดที่ใกล้เวลาที่ชี้", () => {
  const points: [number, number][] = [
    [0, 1],
    [10, 2],
    [20, 3],
  ];
  expect([-5, 4, 6, 14, 99].map((t) => pointAt(points, t)![1])).toEqual([1, 1, 2, 2, 3]);
  expect(pointAt([], 3)).toBeNull();
});
