/* เลื่อนแผนที่ภาพ (BUGS ข้อ 1229)
   ① ล้อเมาส์เลื่อนอย่างเดียวเหมือนหน้าอื่น ซูมจากปุ่ม (BUGS ข้อ 1332) ② ซูมหรือเปลี่ยนจำนวนช่องต่อแถวแล้ว ภาพเดิมอยู่ความสูงเดิมบนจอ
   ③ ช่องของหัวเล่นอยู่ในจอเสมอตอนหนังเดิน · ผู้ใช้เลื่อนหนีไปดูที่อื่นแล้วไม่ดึงกลับ */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { nearMoved } from "../../lib/nearRows";
import { cellAt, rowAt, type Row } from "../../lib/tagging/mapCalc";
import { useSize } from "../scene/useStripBox";
import type { Aim, MapZoom } from "./useMapZoom";

type ScrollIn = {
  box: RefObject<HTMLDivElement | null>;
  rows: Row[];
  tops: number[];
  cols: number;
  /** กว้างของแถว */
  width: number;
  zoom: MapZoom;
  onRow: number;
};
export function useMapScroll({ box, rows, tops, cols, width, zoom, onRow }: ScrollIn) {
  const { height } = useSize(box),
    /** ภาพบนสุดของจอตอนนี้ ใช้ตอนจำนวนช่องต่อแถวเปลี่ยน */
    seen = useRef<Aim | null>(null),
    /** ช่องของหัวเล่นอยู่ในจอ */
    held = useRef(true);

  const show = (row: number) => {
    const el = box.current,
      top = tops[row],
      end = tops[row + 1];
    if (!el || top === undefined || end === undefined) return;
    const h = el.clientHeight,
      { scrollTop: at } = el;
    // เล่นไปข้างหน้าจนพ้นขอบล่าง แถวใหม่ขึ้นมาเกือบบนสุด ดูต่อได้ยาวก่อนเลื่อนอีก
    if (end > at + h) scrollQuiet(el, top - Math.min(h * 0.15, Math.max(0, h - (end - top))));
    else if (top < at) scrollQuiet(el, top - Math.max(0, h * 0.5 - (end - top)));
    else return;
    nearMoved(el, true);
  };
  const isShown = (row: number) => {
    const el = box.current,
      mid = ((tops[row] ?? -1) + (tops[row + 1] ?? -1)) / 2;
    return !!el && row >= 0 && mid >= el.scrollTop && mid <= el.scrollTop + el.clientHeight;
  };
  const look = () => {
    const el = box.current;
    if (!el || !rows.length) return;
    // หัวซีนไม่ใช่ช่องภาพ จำแถวใต้หัวแทน ไม่งั้นวาดใหม่แล้วเลื่อนลงมาเท่าความสูงหัว
    const top = rowAt(tops, el.scrollTop + 1),
      row = rows[top]!.kind === "head" ? top + 1 : top;
    seen.current = { t: rows[row]!.from, y: tops[row]! - el.scrollTop, edge: true };
    held.current = onRow < 0 || isShown(onRow);
  };
  /** เวลาที่จุดนี้บนจอ */
  const aimAt = (x: number, y: number): Aim => {
    const el = box.current!,
      r = el.getBoundingClientRect(),
      row = rows[rowAt(tops, el.scrollTop + y - r.top)];
    if (!row) return { t: 0, y: 0 };
    if (row.kind === "head") return { t: row.from, y: y - r.top };
    const inner = el.firstElementChild!.getBoundingClientRect(),
      i = Math.floor(((x - inner.left) / width) * cols);
    return { t: row.cells[Math.max(0, Math.min(i, row.cells.length - 1))]!.from, y: y - r.top };
  };

  const live = useRef({ look, aimAt, onRow, isShown });
  // oxlint-disable-next-line react/refs -- อ่านในตัวดักเหตุการณ์กับตอนกดปุ่มเท่านั้น
  live.current = { look, aimAt, onRow, isShown };

  useLayoutEffect(() => {
    const el = box.current,
      { anchorRef } = zoom,
      to = anchorRef.current ?? seen.current;
    anchorRef.current = null;
    if (!el || !to || !rows.length) return look();
    const c = cellAt(rows, to.t);
    if (c) scrollQuiet(el, (to.edge ? tops[c.row]! : (tops[c.row]! + tops[c.row + 1]!) / 2) - to.y);
    nearMoved(el, true);
    look();
  }, [rows, tops]); // eslint-disable-line react-hooks/exhaustive-deps
  // หัวเล่นย้ายช่อง หรือจอเล่นเพิ่งเปิดมากินที่แผนที่
  useLayoutEffect(() => {
    if (onRow < 0 || !held.current) return;
    show(onRow);
    held.current = true;
  }, [onRow, height]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const scroll = () => live.current.look();
    el.addEventListener("scroll", scroll, { passive: true });
    return () => el.removeEventListener("scroll", scroll);
  }, [box]);
  // ปุ่มซูมไม่มีจุดที่ชี้ ใช้ช่องของหัวเล่นถ้าอยู่ในจอ ไม่งั้นกลางจอ
  const { aimRef } = zoom;
  useEffect(() => {
    aimRef.current = () => {
      const el = box.current;
      if (!el) return { t: 0, y: 0 };
      const { onRow: row, isShown: shown, aimAt: aim } = live.current,
        r = el.getBoundingClientRect(),
        at = row >= 0 && shown(row) && el.querySelector(".tg-cell.on")?.getBoundingClientRect();
      return at
        ? aim(at.left + at.width / 2, at.top + at.height / 2)
        : aim(r.left + r.width / 2, r.top + Math.min(el.clientHeight, el.scrollHeight) / 2);
    };
  }, [box, aimRef]);
}
