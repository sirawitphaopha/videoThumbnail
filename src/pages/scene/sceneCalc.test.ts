/* ตัวคิดของหน้าฉาก (BUGS ข้อ 1112) */
import { expect, it } from "vitest";
import type { SavedScene, VidTable } from "../../lib/api";
import { Framerate } from "../../lib/vidFrames";
import { beforeOf, framesOf, guessCount, ratioOf, sceneNear, targetsOf, timesOf, withChange } from "./sceneCalc";

const scene = (a: number, b: number, more: Partial<SavedScene> = {}) =>
  ({
    id: `${a}-${b}`,
    from: a / 24,
    to: b / 24,
    frames: [a, b - 1],
    name: "",
    tags: [],
    cover: { at: a / 24, path: "ปก", auto: true },
    ...more,
  }) as unknown as SavedScene;
const table = (more: Partial<VidTable>) => ({ base: 0, start: 0, w: 1920, h: 1080, dar: "16:9", ...more }) as VidTable;

it("เวลาจบคือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย แปลงกลับได้ช่วงเดิม", () => {
  const fr = Framerate.times([0, 42, 83, 125, 167]);
  expect(timesOf({ a: 1, b: 3 }, fr, table({ base: 80, start: 0.05 }))).toEqual({
    from: (42 + 80) / 1000 - 0.05,
    to: (125 + 80) / 1000 - 0.05,
    frames: [1, 2],
  });
  expect(framesOf(scene(5, 9))).toEqual({ a: 5, b: 9 });
});

it("เลือกฉากที่ดูอยู่ ซ้อนกันเอาฉากสั้นกว่า ไม่อยู่ในฉากไหนเอาฉากใกล้สุด", () => {
  const list = [scene(0, 100), scene(40, 60), scene(500, 600)];
  expect(sceneNear(list, 50)?.id).toBe("40-60");
  expect(sceneNear(list, 20)?.id).toBe("0-100");
  expect(sceneNear(list, 400)?.id).toBe("500-600");
  expect(sceneNear([], 5)).toBeNull();
});

it("ค่าก่อนแก้มีเฉพาะช่องที่แก้ เปลี่ยนช่วงแล้วจำปกที่ผู้ใช้เลือกไว้คืนด้วย", () => {
  const own = scene(10, 20, { name: "เดิม", cover: { at: 0.5, path: "ปก", auto: false } });
  expect(beforeOf(own, { name: "ใหม่" })).toEqual({ name: "เดิม" });
  expect(beforeOf(own, { from: 1, to: 2, frames: [1, 2] })).toEqual({
    from: own.from,
    to: own.to,
    frames: own.frames,
    coverAt: 0.5,
  });
  expect(beforeOf(scene(10, 20), { from: 1, to: 2, frames: [1, 2] })).not.toHaveProperty("coverAt");
  expect(beforeOf(scene(10, 20), { coverAt: 3 })).toEqual({ coverAt: null });
});

it("ค่าที่ยังบันทึกไม่เสร็จทับบนจอ หน้าปกยังเป็นใบเดิม", () => {
  const s = scene(10, 20),
    next = withChange(s, { name: "ใหม่", coverAt: 3 });
  expect(next.name).toBe("ใหม่");
  expect(next.cover).toBe(s.cover);
  expect(next).not.toHaveProperty("coverAt");
});

it("สัดส่วนภาพใช้ค่าที่ไฟล์บอก เพี้ยนหรือไม่มีใช้กว้างต่อสูง", () => {
  expect(ratioOf(table({ dar: "12:5" }))).toBeCloseTo(2.4);
  expect(ratioOf(table({ dar: "0:1", w: 720, h: 480 }))).toBeCloseTo(1.5);
  expect(ratioOf(null)).toBeCloseTo(16 / 9);
});

it("จำนวนเฟรมทั้งเรื่องคิดจากฉากที่จำไว้ ไม่น้อยกว่าฉากท้ายสุดที่ใช้คิด", () => {
  expect(guessCount([scene(240, 720)], 150)).toBe(3_600);
  expect(guessCount([scene(240, 720)], 10)).toBe(720);
  expect(guessCount([], 150)).toBe(0);
});

it("ของที่ดูดได้ ปลายของช่วงอื่นกับจุดเปลี่ยนฉาก ไม่มีปลายของช่วงที่กำลังลาก", () => {
  const items = [
      { id: "ก", frames: [0, 99] as [number, number] },
      { id: "ข", frames: [100, 199] as [number, number] },
    ],
    { kinds, list } = targetsOf(items, "ข", [100, 50]);
  expect(list).toEqual([0, 50, 100]);
  expect([kinds.get(100), kinds.get(0)]).toEqual(["cut", "scene"]);
  expect(targetsOf(items, undefined, []).list).toEqual([0, 100, 200]);
});
