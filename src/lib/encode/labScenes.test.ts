/* ฉากที่ใช้ลองกับไฟล์ที่ส่งไปหน้าเทียบ (แผน encode ชั้น 4.2) */
import { expect, it } from "vitest";
import type { SavedScene } from "../api";
import type { LabCell, LabScene } from "../api/lab";
import { filesToCompare, insideCut, middleOf, sceneFrames, sceneOf } from "./labScenes";

const given: LabScene = { why: "dark", from: 10, to: 14, name: "", note: "" };
const saved = (from: number, to: number) => ({ id: "s", from, to, name: "ดาวตก" }) as SavedScene;
const cell = (value: string, made = true): LabCell => ({
  value,
  state: "done",
  bytes: 0,
  whole: null,
  seconds: 0,
  fps: 0,
  scores: [],
  shots: made ? [{ path: `${value}-0.mkv` } as LabCell["shots"][number]] : [],
  why: "",
});

it("ฉากที่จำไว้ใช้ไม่เกินสี่วินาที ปลายตรงขอบเฟรม", () => {
  expect(sceneOf({ given, saved: null }, 24)).toBe(given);
  expect(sceneOf({ given, saved: saved(32.5, 41) }, 24)).toEqual({
    why: "saved",
    from: 32.5,
    to: 36.5,
    name: "ดาวตก",
    note: "",
  });
  expect(sceneOf({ given, saved: saved(5, 6) }, 24).to).toBe(6);
  const fps = 24000 / 1001,
    cut = sceneOf({ given, saved: saved(0, 60) }, fps).to;
  expect(cut).toBeLessThanOrEqual(4);
  expect(cut * fps).toBeCloseTo(95, 6);
});

it("ฉากที่จำไว้นอกช่วงที่ตัดใช้ลองไม่ได้ ดูแค่สี่วินาทีที่จะลอง", () => {
  const can = (from: number, to: number) => insideCut({ from, to }, [10, 20]);
  expect(insideCut({ from: 1, to: 9 }, null)).toBe(true);
  expect([can(10, 14), can(16, 60), can(9, 13), can(17, 21), can(30, 34)]).toEqual([true, true, false, false, false]);
});

it("เฟรมที่ส่งไปหน้าเทียบอยู่ในฉากและตรงขอบเฟรมทุกตัว ตัวที่กดอยู่ในรายการ", () => {
  const at = middleOf(given, 24),
    frames = sceneFrames(given, at, 24);
  expect(at).toBe(12);
  expect(frames).toHaveLength(5);
  expect(frames.map((f) => f.at)).toContain(at);
  for (const f of frames) {
    expect(f.at).toBeGreaterThanOrEqual(given.from);
    expect(f.at).toBeLessThan(given.to);
    expect(f.at * 24).toBeCloseTo(Math.round(f.at * 24), 6);
  }
});

it("เทียบกับต้นฉบับและระดับใกล้สุด เรียงตามค่า แม้พิมพ์ค่าสลับกัน", () => {
  const five = ["24", "16", "20", "9", "18"].map((v) => cell(v));
  expect(filesToCompare("src", five, "20", 0)).toEqual(["src", "16-0.mkv", "18-0.mkv", "20-0.mkv"]);
  expect(filesToCompare("src", five, "24", 0)).toEqual(["src", "18-0.mkv", "20-0.mkv", "24-0.mkv"]);
  // ระดับที่ล้มไม่มีไฟล์
  expect(filesToCompare("src", [cell("16"), cell("18", false), cell("20")], "16", 0)).toEqual([
    "src",
    "16-0.mkv",
    "20-0.mkv",
  ]);
  // ค่าที่ไม่ใช่เลขเรียงตามที่ลอง
  expect(
    filesToCompare(
      "src",
      ["dia", "hex", "umh", "star"].map((v) => cell(v)),
      "star",
      0,
    ),
  ).toEqual(["src", "hex-0.mkv", "umh-0.mkv", "star-0.mkv"]);
});
