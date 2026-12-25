/* ลูกศรขยับปลายฉากที่เลือกทีละเฟรม (BUGS ข้อ 1112) · กดรัวหรือกดค้างนับเป็นการเลื่อนครั้งเดียว บันทึกและเลิกทำทีเดียว */
import { useCallback, useEffect, useRef, useState } from "react";
import { moveEdge, type Edge, type Frames } from "../../lib/scene/strip";
import type { LinePg } from "./linePg";
import { shownAt, within, type EdgeMove, type Walls } from "./useStripDrag";

/** หยุดกดนานเท่านี้จึงบันทึก */
const REST_MS = 280;

/** walls ปลายนี้ไปได้ถึงไหน ไม่ส่งคือทั้งเรื่อง */
export function useNudge(pg: LinePg, walls?: Walls) {
  const { stage, range, count, active } = pg,
    [moving, setMoving] = useState<EdgeMove | null>(null),
    now = useRef<{ edge: Edge; range: Frames } | null>(null),
    timer = useRef(0);

  const save = () => {
    clearTimeout(timer.current);
    const m = now.current;
    if (!m) return;
    now.current = null;
    setMoving(null);
    void stage.land(shownAt(m.edge, m.range));
    pg.setRange(m.range, m.edge === "in" ? "เลื่อนจุดเริ่มฉาก" : "เลื่อนจุดจบฉาก");
  };
  const live = useRef(save);
  // oxlint-disable-next-line react/refs -- อ่านในตัวจับเวลาเท่านั้น
  live.current = save;
  const flush = useCallback(() => live.current(), []);

  const nudge = (edge: Edge, by: number) => {
    const from = (now.current?.edge === edge && now.current.range) || range;
    if (!from || !pg.ready) return;
    const next = moveEdge(from, edge, within((edge === "in" ? from.a : from.b) + by, walls?.(edge)), count);
    now.current = { edge, range: next };
    setMoving({ edge, range: next, snap: null });
    stage.show(shownAt(edge, next));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, REST_MS);
  };
  // ออกจากหน้าก่อนครบเวลา บันทึกเลย
  useEffect(() => {
    if (!active) flush();
  }, [active, flush]);
  return { moving, nudge, flush };
}
