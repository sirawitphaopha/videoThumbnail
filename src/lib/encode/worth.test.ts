/* รายการเรื่องที่แปลงแล้วคุ้ม ผลรวม แท่งขนาด และเรื่องที่อยู่ในคิวแล้ว (แผน encode ชั้น 4.3) */
import { expect, test } from "vitest";
import type { EncodeItem } from "../api";
import type { WorthRow } from "../api/aim";
import { barOf, fileOf, gainText, pathKey, queuedPaths, sumGain } from "./worth";

const GB = 1024 ** 3;
const row = (more: Partial<WorthRow> = {}): WorthRow => ({
  movie: "m-1",
  path: "D:\\หนัง\\ก.mkv",
  title: "ก",
  adult: false,
  size: 40 * GB,
  gain: { low: 20 * GB, high: 30 * GB },
  why: "H.264 1080p 28 Mbps",
  thumb: null,
  ...more,
});

test("ผลรวมบวกทีละปลาย และบอกเป็นช่วงที่มีหน่วยทั้งสองข้าง", () => {
  const sum = sumGain([row(), row({ gain: { low: 5 * GB, high: 6 * GB } })]);
  expect(sum).toEqual({ low: 25 * GB, high: 36 * GB });
  expect(gainText(sum)).toBe("25.0 GB ถึง 36.0 GB");
  expect(sumGain([])).toEqual({ low: 0, high: 0 });
});

test("แท่งขนาด เหลือแน่บวกอาจได้คืนบวกได้คืนแน่เท่ากับทั้งไฟล์", () => {
  expect(barOf(row())).toEqual({ kept: 25, maybe: 25 });
});

test("ที่ส่งเข้าคิวมีแค่สี่ช่องของเรื่อง คลังผู้ใหญ่ยังบอกว่าเป็นผู้ใหญ่", () => {
  expect(fileOf(row({ adult: true }))).toEqual({ path: "D:\\หนัง\\ก.mkv", movie: "m-1", title: "ก", adult: true });
});

test("เรื่องที่อยู่ในคิว ตัวใหญ่ตัวเล็กเป็นไฟล์เดียวกัน เสร็จแล้วกับฉากที่ตัดมาไม่นับ", () => {
  const item = (src: string, state: EncodeItem["state"], more = {}) =>
    ({ state, job: { src, cut: null, ...more } }) as unknown as EncodeItem;
  const queued = queuedPaths([
    item("D:\\หนัง\\A.mkv", "wait"),
    item("D:\\หนัง\\B.mkv", "done"),
    item("D:\\หนัง\\C.mkv", "wait", { cut: [1, 2] }),
    item("D:\\หนัง\\D.mkv", "work", { scene: { id: 1 } }),
    item("D:\\หนัง\\E.mkv", "fail"),
  ]);
  const has = (path: string) => queued.has(pathKey(path));
  expect(["d:\\หนัง\\a.MKV", "D:\\หนัง\\B.mkv", "D:\\หนัง\\C.mkv", "D:\\หนัง\\D.mkv", "D:\\หนัง\\E.mkv"].map(has)).toEqual([
    true,
    false,
    false,
    false,
    true,
  ]);
});
