/* เวลาและลำดับของหน้าเทียบเฟรม (แผน encode ชั้น 4.1) */
import * as fc from "fast-check";
import { expect, it } from "vitest";
import type { CompareFile, CompareSure } from "../api/compare";
import {
  bestOf,
  frameBeside,
  frameOf,
  indexAt,
  nudged,
  rebased,
  stepped,
  unfair,
  withFrames,
  type Frame,
} from "./timing";

const file = (path: string, offset = 0, sure: CompareSure = "known", more: Partial<CompareFile["facts"]> = {}) =>
  ({
    path,
    label: path,
    kind: "other",
    offset,
    sure,
    facts: {
      codec: "hevc",
      width: 1920,
      height: 1080,
      fps: 24,
      bits: 10,
      hdr: "",
      kbps: 1000,
      size: 1,
      line: "",
      ...more,
    },
  }) as CompareFile;
const list = (...at: number[]): Frame[] => at.map((t) => ({ at: t, why: "dark" }));

it("เปลี่ยนต้นฉบับแล้วทุกไฟล์ยังอยู่เฟรมเดิม", async () => {
  const seconds = fc.double({ min: -600, max: 600, noNaN: true });
  await fc.assert(
    fc.property(seconds, seconds, fc.double({ min: 0, max: 7200, noNaN: true }), (b, c, at) => {
      const old = [file("a"), file("b", b), file("c", c)],
        { files, by } = rebased(old, "a", "b");
      // เวลาในไฟล์ = เวลาในต้นฉบับ - offset ต้องเท่าเดิมทุกไฟล์
      for (const [i, f] of files.entries()) expect(at - by - f.offset).toBeCloseTo(at - old[i]!.offset, 6);
      expect(files[1]).toMatchObject({ offset: 0, sure: "known" });
    }),
  );
});
it("ต้นฉบับเดิมรู้ระยะแค่ไหน ขึ้นกับว่าไฟล์ใหม่จับคู่มายังไง", () => {
  const { files } = rebased([file("a"), file("b", 2, "manual"), file("c", 1, "matched")], "a", "b");
  expect(files.map((f) => f.sure)).toEqual(["manual", "known", "matched"]);
});
it("ไฟล์ใหม่ยังไม่ได้จับคู่ ทุกไฟล์ต้องจับใหม่", () => {
  const { files, by } = rebased([file("a"), file("b", 0, "none"), file("c", 5)], "a", "b");
  expect(by).toBe(0);
  expect(files.map((f) => [f.offset, f.sure])).toEqual([
    [0, "none"],
    [0, "known"],
    [0, "none"],
  ]);
});
it("เดินหน้าเฉพาะไฟล์ เวลาในไฟล์นั้นเพิ่มหนึ่งเฟรมของมันเอง", () => {
  const f = file("tv", 3, "matched", { fps: 30 }),
    next = nudged(f, 1);
  expect(100 - next.offset - (100 - f.offset)).toBeCloseTo(1 / 30, 9);
  expect(next.sure).toBe("manual");
  expect(nudged(next, -1).offset).toBeCloseTo(3, 9);
});
it("เดินทีละเฟรมจากเวลาจริงของภาพ ไม่สะสมเศษ และไม่ติดลบ", () => {
  expect(stepped(10.02, 10, 25, 1)).toBeCloseTo(10.04, 9);
  expect(stepped(10, null, 25, -1)).toBeCloseTo(9.96, 9);
  expect(stepped(0, 0, 25, -1)).toBe(0);
  expect(frameOf(0)).toBeCloseTo(1001 / 24000, 9);
});
it("เฟรมเดียวกันไม่ซ้ำในรายการ และเรียงตามเวลา", () => {
  const out = withFrames(list(100), [{ at: 100.01, why: "like" }, { at: 20, why: "own" }, ...list(300)], 24);
  expect(out.map((f) => f.at)).toEqual([20, 100, 300]);
  expect(indexAt(out, 100.019, 24)).toBe(1);
  expect(indexAt(out, 100.03, 24)).toBe(-1);
});
it("ไปเฟรมถัดไปจากนอกรายการ ได้ตัวที่ใกล้สุดทางนั้น", () => {
  const frames = list(10, 20, 30);
  expect(frameBeside(frames, 20, 24, 1)?.at).toBe(30);
  expect(frameBeside(frames, 20, 24, -1)?.at).toBe(10);
  expect(frameBeside(frames, 24, 24, -1)?.at).toBe(20);
  expect(frameBeside(frames, 30, 24, 1)).toBeNull();
});
it("เฟรมคนละชนิดเทียบกันไม่ยุติธรรม ไม่รู้ชนิดไม่นับ", () => {
  expect(unfair(["B", "I", "B"])).toEqual(["I", "B"]);
  expect(unfair(["B", "B", ""])).toEqual([]);
});
it("ต้นฉบับที่เดาให้ ละเอียดสุดก่อน แล้วบิตเรต", () => {
  const files = [
    file("a", 0, "known", { kbps: 9000 }),
    file("b", 0, "known", { width: 3840, height: 2160 }),
    file("c"),
  ];
  expect(bestOf(files)?.path).toBe("b");
  expect(bestOf([files[2]!, files[0]!])?.path).toBe("a");
});
