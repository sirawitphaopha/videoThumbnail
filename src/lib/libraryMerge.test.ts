/* รวมหนังที่ทยอยอ่านเสร็จเข้ารายการ (BUGS ข้อ 1424.2) */
import { expect, it } from "vitest";
import type { Movie } from "./api";
import { keepSame, mergeMovies, moveMovies } from "./libraryMerge";

const film = (id: string, path: string, rating = 0) => ({ id, path, rating }) as Movie;
const ids = (l: Movie[]) => l.map((m) => `${m.id}${m.rating}`).join(" ");

it("เลขไฟล์ตรงกันแทนที่เดิม เรื่องใหม่ต่อท้าย ลำดับเดิมไม่ขยับ", () => {
  const was = [film("a", "1"), film("b", "2"), film("c", "3")];
  expect(ids(mergeMovies(was, [film("b", "2", 5), film("d", "4")]))).toBe("a0 b5 c0 d0");
  expect(ids(was)).toBe("a0 b0 c0");
});
it("ที่อยู่เดิมเลขไฟล์เปลี่ยน แทนที่เดิมไม่ขึ้นซ้ำ", () =>
  expect(ids(mergeMovies([film("a", "1"), film("b", "2")], [film("x", "1")]))).toBe("x0 b0"));
it("เรื่องเดียวกันมาสองครั้งในก้อนเดียว ใช้ครั้งหลัง", () =>
  expect(ids(mergeMovies([], [film("a", "1", 1), film("a", "1", 2)]))).toBe("a2"));
it("อ่านจบแล้วไม่มีอะไรเปลี่ยน ได้รายการเดิมก้อนเดิม", () => {
  const was = [film("a", "1"), film("b", "2")];
  expect(keepSame(was, [film("a", "1"), film("b", "2")])).toBe(was);
});
it("อ่านจบแล้วเปลี่ยนเรื่องเดียว เรื่องอื่นยังเป็นก้อนเดิม เรื่องที่หายไม่ค้าง ลำดับตามที่ส่งมา", () => {
  const was = [film("a", "1"), film("b", "2"), film("c", "3")],
    got = keepSame(was, [film("c", "3"), film("a", "1", 4)]);
  expect(ids(got)).toBe("c0 a4");
  expect(got[0]).toBe(was[2]);
});
it("ห่อใหม่แล้วเลขเปลี่ยน แทนใบเดิมที่เดิม เรื่องอื่นเป็นก้อนเดิม", () => {
  const was = [film("a", "1", 4), film("b", "2")],
    got = moveMovies(was, [{ was: "a", movie: film("x", "9", 4) }]);
  expect(ids(got)).toBe("x4 b0");
  expect(got[1]).toBe(was[1]);
});
