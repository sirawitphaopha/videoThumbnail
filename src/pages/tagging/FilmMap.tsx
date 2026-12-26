/* แผนที่ภาพทั้งเรื่อง (BUGS ข้อ 1229 · แผนใหญ่ข้อ 3.9 3.11) · ความสูงทุกแถวคิดเป็นเลขได้ จึงเลื่อนไปช่องไหนก็ตรงโดยไม่ต้องวัดหน้าจอ
   วาดเฉพาะแถวใกล้จอ (lib/nearRows.ts) · การเลื่อน ซูม และตามหัวเล่นอยู่ useMapScroll.ts · ลากคลุมช่องอยู่ useMapDrag.ts */
import { memo, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { TagSpan } from "../../lib/api";
import { useNearRows } from "../../lib/nearRows";
import {
  cellAt,
  colsOf,
  GAP,
  HEAD_H,
  rowsOf,
  sectionsOf,
  topsOf,
  type CellRow,
  type CellSize,
  type Part,
  type Span,
  type Zoom,
} from "../../lib/tagging/mapCalc";
import { coverOf, marksOf } from "../../lib/tagging/mapBars";
import type { Spot } from "../../lib/tagging/spot";
import type { Tiles } from "../../lib/tagging/tiles";
import { useSize } from "../scene/useStripBox";
import { cellLane, Cells, Head, keyOf } from "./MapRow";
import type { Cuts } from "./useCuts";
import { useMapDrag } from "./useMapDrag";
import { useMapScroll } from "./useMapScroll";
import type { MapZoom } from "./useMapZoom";

/** หยุดเลื่อนเท่านี้จึงขอภาพตรงเวลา */
const REST_MS = 90;

/** จุดที่น่าจะเปลี่ยนซีนในแถวนี้ ลำดับช่อง:วินาที */
const maybeIn = (r: CellRow, all: readonly number[]) =>
  all
    .flatMap((t) => {
      const i = r.cells.findIndex((c) => t >= c.from && t < c.to);
      return i < 0 ? [] : [`${i}:${t}`];
    })
    .join(" ");

const useRows = (zoom: Zoom, scenes: Part[], cols: number) =>
  useMemo(() => (cols ? rowsOf(sectionsOf(zoom, scenes), cols) : []), [zoom, scenes, cols]);

type MapProps = {
  path: string;
  tiles: Tiles;
  scenes: Part[];
  cuts: Cuts;
  zoom: MapZoom;
  size: CellSize;
  spot: Spot;
  /** หน้านี้อยู่บนจอ */
  active: boolean;
  onPick: (t: number) => void;
  spans: readonly TagSpan[];
  /** ช่วงที่เลือกอยู่ */
  range: Span | null;
  /** ลากคลุมช่องแล้วได้ช่วงนี้ · null คือแก้ไม่ได้ */
  onRange: ((s: Span) => void) | null;
};
export default memo(function FilmMap(p: MapProps) {
  const { path, tiles, scenes, cuts, zoom, size, spot, active, onPick, spans, onRange } = p;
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
  const drag = useMapDrag({
      box,
      onRange,
      cellOf: (from) => {
        // ลงกลางช่อง เวลาบนป้ายกับเวลาจริงปัดเศษไม่เท่ากัน
        const at = cellAt(rows, from + 1e-6),
          row = at && rows[at.row];
        return row?.kind === "cells" ? row.cells[at!.i]! : null;
      },
    }),
    range = drag.live ?? p.range,
    marks = useMemo(() => rows.map((r) => marksOf(r, spans)), [rows, spans]),
    cellW = cols ? (width - GAP * (cols - 1)) / cols : 0;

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

  const { wasDrag } = drag,
    pick = useCallback(
      (e: React.MouseEvent) => {
        if (wasDrag()) return;
        const maybe = (e.target as HTMLElement).closest<HTMLElement>("[data-tg-maybe]");
        if (maybe) return cuts.add(Number(maybe.dataset.tgMaybe));
        const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-tg-cell]");
        if (cell) onPick(Number(cell.dataset.tgCell));
      },
      [onPick, wasDrag, cuts],
    ),
    fold = useCallback(() => zoom.fold(), [zoom]),
    many = scenes.length > 1;
  return (
    <div
      className={"tg-map" + (drag.live ? " dragging" : "")}
      ref={box}
      onClick={pick}
      {...drag.hold}
      tabIndex={-1}
      data-tg-map
      data-sec={zoom.sec}
      data-cols={cols}
    >
      <div
        className="tg-rows"
        ref={root}
        style={{ "--tg-n": cols, "--tg-h": `${cellH}px`, "--tg-gap": `${GAP}px`, "--tg-hh": `${HEAD_H}px` } as object}
      >
        {rows.map((r, i) =>
          r.kind === "head" ? (
            <Head
              key={r.key}
              row={r}
              many={many}
              auto={!cuts.own}
              onJoin={cuts.why ? null : cuts.drop}
              canOpen={zoom.base > 5}
              onOpen={zoom.open}
              onFold={fold}
            />
          ) : (
            <Cells
              key={r.key}
              row={r}
              far={i < a || i >= b}
              tiles={tiles}
              on={i === onRow ? onCell! : -1}
              marks={marks[i]!}
              cover={coverOf(r, range)?.join("-") ?? ""}
              cellW={cellW}
              maybe={cuts.why ? "" : maybeIn(r, cuts.maybe)}
            />
          ),
        )}
      </div>
    </div>
  );
});
