/* หาภาพหยาบของช่องจากแผ่นภาพ (BUGS ข้อ 1229) */
import { expect, it } from "vitest";
import type { FilmMap } from "../api";
import { tileAt, tilesOf, tileStyle, type Tile } from "./tiles";

const sheet = (n: number) => ({ path: `s${n}`, times: [0, 1, 2, 3].map((i) => (n * 4 + i) * 6) }),
  map = (done: boolean, n = 2): FilmMap => ({
    cols: 2,
    rows: 2,
    tile: [160, 90],
    sheets: Array.from({ length: n }, (_, i) => sheet(i)),
    cuts: [],
    done,
  }),
  urls = ["a", "b"];

it("ได้ภาพที่เวลาใกล้สุด พร้อมที่บนแผ่น", () => {
  const tiles = tilesOf(map(true), urls);
  expect(tiles.ratio).toBeCloseTo(16 / 9);
  expect(tileAt(tiles, 20)).toEqual({ t: 18, url: "a", x: 1, y: 1 });
  expect(tileAt(tiles, 22)).toMatchObject({ t: 24, url: "b", x: 0, y: 0 });
});

it("ยังทำไม่ถึงให้รอ ทำจบแล้วใช้ภาพสุดท้าย", () => {
  expect(tileAt(tilesOf(map(false), urls), 45)).toBe("wait");
  expect(tileAt(tilesOf(map(true), urls), 45)).toMatchObject({ t: 42 });
  expect(tileAt(tilesOf({ ...map(false, 0), tile: [0, 0] }, []), 0)).toBe("wait");
});

it("แผ่นที่โหลดไม่ได้ ไม่เอาภาพไกล ๆ มาแทน", () => {
  const far: FilmMap = { ...map(true), sheets: [sheet(0), { path: "x", times: [600, 606, 612, 618] }] },
    tiles = tilesOf(far, ["a", null]);
  expect(tileAt(tiles, 610)).toBe("none");
});

it("ตำแหน่งบนแผ่นเป็นร้อยละของที่เหลือ", () => {
  const tiles = tilesOf(map(true), urls);
  expect(tileStyle(tileAt(tiles, 18) as Tile, tiles)).toMatchObject({
    backgroundSize: "200% 200%",
    backgroundPosition: "100% 100%",
  });
});
