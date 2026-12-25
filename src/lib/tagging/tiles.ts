/* ภาพหยาบของแผนที่ หาช่องบนแผ่นที่เวลาใกล้สุด (BUGS ข้อ 1229) · ฟังก์ชันล้วน */
import type { FilmMap } from "../api";

/** ช่องหนึ่งบนแผ่น x y เป็นลำดับคอลัมน์กับแถว */
export type Tile = { t: number; url: string; x: number; y: number };
export type Tiles = {
  list: Tile[];
  cols: number;
  rows: number;
  /** กว้างต่อสูงของภาพหนัง */
  ratio: number;
  done: boolean;
};

export const NO_TILES: Tiles = { list: [], cols: 1, rows: 1, ratio: 16 / 9, done: false };

/** คีย์เฟรมห่างกันไม่เกินนี้ ไกลกว่านี้ภาพนั้นไม่ใช่ของช่องนี้ */
const FAR = 60;

/** urls ที่อยู่ภาพของแต่ละแผ่นที่โหลดเสร็จแล้ว แผ่นที่โหลดไม่ได้เป็น null */
export function tilesOf(map: FilmMap, urls: readonly (string | null)[]): Tiles {
  const [w, h] = map.tile,
    list = map.sheets.flatMap((s, n) => {
      const url = urls[n];
      return url ? s.times.map((t, i) => ({ t, url, x: i % map.cols, y: Math.floor(i / map.cols) })) : [];
    });
  return {
    list: list.sort((a, b) => a.t - b.t),
    cols: map.cols,
    rows: map.rows,
    ratio: w && h ? w / h : NO_TILES.ratio,
    done: map.done,
  };
}

/** wait ยังทำไปไม่ถึง · none ทำจบแล้วแต่ช่วงนี้ไม่มีภาพ */
export function tileAt({ list, done }: Tiles, t: number): Tile | "wait" | "none" {
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.t < t) lo = mid + 1;
    else hi = mid;
  }
  const after = list[lo],
    before = list[lo - 1];
  // ทำจากต้นเรื่องไปท้ายเรื่อง ยังไม่มีภาพหลังเวลานี้คือยังทำไม่ถึง
  if (!after && !done) return "wait";
  const near = !before || (after && after.t - t < t - before.t) ? after : before;
  if (!near || Math.abs(near.t - t) > FAR) return done ? "none" : "wait";
  return near;
}

/** ภาพช่องนั้นเต็มกรอบ */
export const tileStyle = (tile: Tile, { cols, rows }: Tiles): React.CSSProperties => ({
  backgroundImage: `url("${tile.url}")`,
  backgroundSize: `${cols * 100}% ${rows * 100}%`,
  backgroundPosition: `${cols > 1 ? (tile.x / (cols - 1)) * 100 : 0}% ${rows > 1 ? (tile.y / (rows - 1)) * 100 : 0}%`,
});
