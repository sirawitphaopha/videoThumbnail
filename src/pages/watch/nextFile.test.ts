/* หนังเรื่องถัดไปในโฟลเดอร์เดียวกัน (BUGS ข้อ 1264) */
import { expect, it } from "vitest";
import { nextOf } from "./nextFile";

const dir = "E:\\หนัง\\",
  files = ["ตอนที่ 10.mkv", "ตอนที่ 2.mkv", "ตอนที่ 1.mkv", "แถม\\ตอนที่ 1.5.mkv"].map((f) => dir + f);

it("เรียงตามเลขในชื่อ ตอนที่ 2 ต่อด้วยตอนที่ 10 ไม่เข้าโฟลเดอร์ย่อย", () => {
  expect(nextOf(files, `${dir}ตอนที่ 1.mkv`)).toBe(`${dir}ตอนที่ 2.mkv`);
  expect(nextOf(files, `${dir}ตอนที่ 2.mkv`)).toBe(`${dir}ตอนที่ 10.mkv`);
});

it("ชื่อที่ไม่มีเลขมาก่อนภาคสอง แบบชื่อหนังภาคต่อ", () => {
  const film = [`${dir}หนัง 2.mkv`, `${dir}หนัง.mkv`];
  expect(nextOf(film, `${dir}หนัง.mkv`)).toBe(`${dir}หนัง 2.mkv`);
});

it("ตัวพิมพ์เล็กใหญ่ของที่อยู่ไม่ตรงกันก็หาเจอ", () => {
  expect(nextOf(files, `e:\\หนัง\\ตอนที่ 1.MKV`)).toBe(`${dir}ตอนที่ 2.mkv`);
});

it("เรื่องสุดท้าย หรือไม่เจอตัวเองในโฟลเดอร์ ไม่มีเรื่องถัดไป", () => {
  expect(nextOf(files, `${dir}ตอนที่ 10.mkv`)).toBeNull();
  expect(nextOf(files, `${dir}หายไปแล้ว.mkv`)).toBeNull();
});
