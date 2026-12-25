/* แบ่งช่อง ซูม และย่อซีนอื่นของแผนที่ภาพ (BUGS ข้อ 1229) */
import { expect, it } from "vitest";
import {
  cellAt,
  colsOf,
  minutes,
  rowAt,
  rowsOf,
  scenesOf,
  secOf,
  sectionsOf,
  stamp,
  stretchAt,
  topsOf,
  zoomBy,
  zoomTo,
  type Row,
  type Zoom,
} from "./mapCalc";

const HOUR = 3600,
  FILM = 2.5 * HOUR,
  ONE = scenesOf(null, FILM),
  SIX = scenesOf([600, 2400, 4000, 5000, 7000], FILM),
  START: Zoom = { wide: 20, focus: null };
const cellsIn = (rows: Row[]) => rows.reduce((n, r) => n + (r.kind === "cells" ? r.cells.length : 0), 0);
/** ช่องต่อกันครบทั้งเรื่อง ไม่ซ้อนและไม่ขาด */
const whole = (rows: Row[]) => {
  let at = 0;
  for (const r of rows)
    if (r.kind === "cells")
      for (const c of r.cells) {
        expect(c.from).toBeCloseTo(at, 6);
        at = c.to;
      }
  expect(at).toBeCloseTo(FILM, 6);
};

it("ไม่มีเส้นแบ่งได้ซีนเดียว เส้นซ้ำหรือนอกเรื่องไม่นับ", () => {
  expect(ONE).toEqual([{ n: 1, from: 0, to: FILM }]);
  expect(scenesOf([50, 0, 50.1, 999, 20], 100).map((s) => [s.from, s.to])).toEqual([
    [0, 20],
    [20, 50],
    [50, 100],
  ]);
});

it("ช่องละ 20 วินาที สองชั่วโมงครึ่งได้ 450 ช่อง ต่อกันครบ", () => {
  const rows = rowsOf(sectionsOf(START, ONE), 8);
  expect(cellsIn(rows)).toBe(450);
  whole(rows);
});

it("ซีนเดียวทั้งเรื่อง ซูมแล้วแตกเฉพาะสิบนาทีรอบจุดที่ชี้ ที่เหลือย่อเหลือแถวเดียว", () => {
  const near = zoomBy(START, 1, 5000, 20, ONE),
    near5 = zoomBy(near, 1, 5000, 20, ONE);
  expect([secOf(near), secOf(near5)]).toEqual([10, 5]);
  const { from, to } = near5.focus!;
  expect(to - from).toBe(600);
  expect(from <= 5000 && to > 5000 && from % 20 === 0).toBe(true);
  const sections = sectionsOf(near5, ONE),
    rows = rowsOf(sections, 8);
  expect(sections.map((s) => [s.piece, s.row])).toEqual([
    ["before", true],
    ["open", false],
    ["after", true],
  ]);
  expect(cellsIn(rows)).toBe(8 + 120 + 8);
  whole(rows);
  expect(zoomBy(near5, 1, 5000, 20, ONE)).toBe(near5);
});

it("ซูมออกย้อนทางเดิม แล้วออกต่อได้ถึงช่องละหนึ่งนาที", () => {
  let z = zoomTo(START, 5, 5000, 20, ONE);
  const seen = [secOf(z)];
  for (let i = 0; i < 4; i++) seen.push(secOf((z = zoomBy(z, -1, 5000, 20, ONE))));
  expect(seen).toEqual([5, 10, 20, 60, 60]);
  expect(z.focus).toBeNull();
});

it("ซีนไม่ยาวขยายทั้งซีน ซีนอื่นซีนละแถว", () => {
  const z = zoomBy(START, 1, 1000, 20, SIX),
    sections = sectionsOf(z, SIX);
  expect(z.focus).toMatchObject({ n: 2, from: 600, to: 2400, sec: 10 });
  expect(sections.filter((s) => s.row).length).toBe(SIX.length - 1);
  whole(rowsOf(sections, 9));
});

it("ชี้ช่วงที่ย่ออยู่แล้วซูมเข้า ย้ายไปขยายช่วงนั้น", () => {
  const z = zoomBy(zoomTo(START, 5, 1000, 20, SIX), 1, 4500, 20, SIX);
  expect(z.focus).toMatchObject({ n: 4, sec: 10 });
});

it("ค่าตั้งต้น 5 วินาที ทั้งเรื่อง 1,800 ช่อง ไม่ต้องขยายช่วง", () => {
  const z = zoomTo({ wide: 5, focus: null }, 5, 100, 5, ONE);
  expect(cellsIn(rowsOf(sectionsOf(z, ONE), 9))).toBe(1800);
  expect(zoomBy(z, 1, 100, 5, ONE)).toBe(z);
});

it("ช่วงที่ขยายไม่เลยท้ายเรื่องและไม่เหลือเศษช่องเดียว", () => {
  const last = stretchAt(ONE, FILM - 1, 20);
  expect(last.to).toBe(FILM);
  const odd = scenesOf(null, FILM + 7);
  expect(stretchAt(odd, FILM + 3, 20).to).toBe(FILM + 7);
  expect(stretchAt(ONE, 3, 20).from).toBe(0);
});

it("หาช่องจากเวลา เลยท้ายเรื่องได้ช่องสุดท้าย", () => {
  const rows = rowsOf(sectionsOf(START, SIX), 8),
    at = (t: number) => {
      const c = cellAt(rows, t)!,
        r = rows[c.row]!;
      return r.kind === "cells" ? r.cells[c.i]!.from : null;
    };
  expect([at(0), at(599), at(600), at(FILM + 50)]).toEqual([0, 580, 600, 8980]);
});

it("ความสูงแถวกับแถวที่จุดนั้นอยู่ตรงกัน", () => {
  const rows = rowsOf(sectionsOf(START, ONE), 8),
    tops = topsOf(rows, 80);
  expect(tops.length).toBe(rows.length + 1);
  for (const i of [0, 1, 7, rows.length - 1]) expect(rowAt(tops, tops[i]! + 3)).toBe(i);
  expect(rowAt(tops, 1e9)).toBe(rows.length - 1);
});

it("จอ 2K ได้ช่องใหญ่กว่าจอเล็ก และมากช่องกว่า", () => {
  const small = colsOf(1044, "m", 20),
    big = colsOf(2324, "m", 20);
  expect(big).toBeGreaterThan(small);
  expect(2324 / big).toBeGreaterThan(1044 / small);
});

it("เวลากับความยาว", () => {
  expect([stamp(0), stamp(3725.9), stamp(59.9999999)]).toEqual(["0:00:00", "1:02:05", "0:01:00"]);
  expect([minutes(45), minutes(600), minutes(FILM)]).toEqual(["45 วินาที", "10 นาที", "150 นาที"]);
});
