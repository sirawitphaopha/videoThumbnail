/* แผนที่ภาพทั้งเรื่อง (BUGS ข้อ 1229 · แผนใหญ่ข้อ 3.9 3.11) · ความสูงทุกแถวคิดเป็นเลขได้ จึงเลื่อนไปช่องไหนก็ตรงโดยไม่ต้องวัดหน้าจอ
   วาดเฉพาะแถวใกล้จอ (lib/nearRows.ts) · การเลื่อน ซูม และตามหัวเล่นอยู่ useMapScroll.ts */
import { memo, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useNearRows } from "../../lib/nearRows";
import {
  cellAt,
  colsOf,
  GAP,
  HEAD_H,
  rowsOf,
  sectionsOf,
  topsOf,
  type CellSize,
  type Part,
  type Zoom,
} from "../../lib/tagging/mapCalc";
import type { Spot } from "../../lib/tagging/spot";
import type { Tiles } from "../../lib/tagging/tiles";
import { useSize } from "../scene/useStripBox";
import { cellLane, Cells, Head, keyOf } from "./MapRow";
import { useMapScroll } from "./useMapScroll";
import type { MapZoom } from "./useMapZoom";

/** หยุดเลื่อนเท่านี้จึงขอภาพตรงเวลา */
const REST_MS = 90;

const useRows = (zoom: Zoom, scenes: Part[], cols: number) =>
  useMemo(() => (cols ? rowsOf(sectionsOf(zoom, scenes), cols) : []), [zoom, scenes, cols]);

type MapProps = {
  path: string;
  tiles: Tiles;
  scenes: Part[];
  zoom: MapZoom;
  size: CellSize;
  spot: Spot;
  /** หน้านี้อยู่บนจอ */
  active: boolean;
  onPick: (t: number) => void;
};
export default memo(function FilmMap({ path, tiles, scenes, zoom, size, spot, active, onPick }: MapProps) {
  const box = useRef<HTMLDivElement>(null),
    root = useRef<HTMLDivElement>(null),
    { width } = useSize(root),
    cols = width ? colsOf(width, size, zoom.sec) : 0,
    cellH = cols ? Math.round((width - GAP * (cols - 1)) / cols / tiles.ratio) : 0,
    rows = useRows(zoom.zoom, scenes, cols),
    tops = useMemo(() => topsOf(rows, cellH), [rows, cellH]),
    [a, b] = useNearRows(root, rows.length, 14, (r) => r.children),
    // ข้อความเดียวกันคือช่องเดิม หัวเล่นเดินในช่องเดิมจึงไม่วาดใหม่
    on = useSyncExternalStore(spot.sub, () => {
      const t = spot.now(),
        c = t === null ? null : cellAt(rows, t);
      return c ? `${c.row}:${c.i}` : "";
    }),
    [onRow, onCell] = on ? on.split(":").map(Number) : [-1, -1];
  useMapScroll({ box, rows, tops, cols, width, zoom, onRow: onRow! });

  useEffect(() => {
    const near = active ? rows.slice(a, b) : [],
      mid = (b - a) / 2,
      // แถวกลางจอก่อน แล้วค่อยแถวที่วาดเผื่อไว้
      need = near
        .map((r, i) => ({ r, off: Math.abs(i - mid) }))
        .sort((x, y) => x.off - y.off)
        .flatMap(({ r }) => (r.kind === "cells" && r.exact ? r.cells : []))
        .map((c) => ({ frame: keyOf(c.from), t: c.from }));
    const id = setTimeout(() => {
      cellLane.open(path);
      cellLane.want(need);
    }, REST_MS);
    return () => clearTimeout(id);
  }, [path, rows, a, b, active]);

  const pick = useCallback(
      (e: React.MouseEvent) => {
        const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-tg-cell]");
        if (cell) onPick(Number(cell.dataset.tgCell));
      },
      [onPick],
    ),
    fold = useCallback(() => zoom.fold(), [zoom]),
    many = scenes.length > 1;
  return (
    <div className="tg-map" ref={box} onClick={pick} tabIndex={-1} data-tg-map data-sec={zoom.sec} data-cols={cols}>
      <div
        className="tg-rows"
        ref={root}
        style={{ "--tg-n": cols, "--tg-h": `${cellH}px`, "--tg-gap": `${GAP}px`, "--tg-hh": `${HEAD_H}px` } as object}
      >
        {rows.map((r, i) =>
          r.kind === "head" ? (
            <Head key={r.key} row={r} many={many} canOpen={zoom.base > 5} onOpen={zoom.open} onFold={fold} />
          ) : (
            <Cells key={r.key} row={r} far={i < a || i >= b} tiles={tiles} on={i === onRow ? onCell! : -1} />
          ),
        )}
      </div>
    </div>
  );
});
