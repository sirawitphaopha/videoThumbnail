/* หนังเรื่องถัดไป ในโฟลเดอร์เดียวกันกับตามรหัสในคลังหนังผู้ใหญ่ (BUGS ข้อ 1264 1457) */
import { expect, it } from "vitest";
import type { Movie } from "../../lib/api";
import { nextByCode, nextOf } from "./nextFile";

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

/** เลขเรื่องใช้ชื่อไฟล์ codes คือรหัสที่คลังรู้ของแต่ละเรื่อง */
const film = (name: string, folder = "ก") => ({ id: name, name, path: `E:\\${folder}\\${name}.mp4` }) as Movie,
  codes: Record<string, string> = {
    "[เว็บหนึ่ง]__AAA-002": "AAA-002",
    "zz AAA-010": "AAA-010",
    "[เว็บหนึ่ง]__BBB-001": "BBB-001",
  },
  shelf = [film("[เว็บหนึ่ง]__AAA-002"), film("[เว็บหนึ่ง]__BBB-001"), film("zz AAA-010", "ข"), film("ไม่มีรหัส")],
  codeOf = (m: Movie) => codes[m.id] ?? "";

it("คลังหนังผู้ใหญ่ไปรหัสถัดไป ไม่สนชื่อเว็บหน้าชื่อไฟล์ และข้ามโฟลเดอร์ได้", () => {
  expect(nextByCode(shelf, codeOf, shelf[0]!.path)).toEqual({ path: shelf[2]!.path, name: "AAA-010" });
  expect(nextByCode(shelf, codeOf, shelf[2]!.path.toUpperCase())?.name).toBe("BBB-001");
});

it("รหัสสุดท้ายไม่มีเรื่องถัดไป เรื่องที่ไม่มีรหัสให้หาในโฟลเดอร์แทน", () => {
  expect(nextByCode(shelf, codeOf, shelf[1]!.path)).toBeNull();
  expect(nextByCode(shelf, codeOf, shelf[3]!.path)).toBeUndefined();
});
