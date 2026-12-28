/* ซูมของแผนที่ภาพ (BUGS ข้อ 1229) · สูตรอยู่ lib/tagging/mapCalc.ts · ซูมแล้วภาพที่ดูอยู่อยู่ที่เดิมบนจอ (anchor) */
import { useCallback, useMemo, useRef, useState } from "react";
import {
  fitZoom,
  secOf,
  zoomBy,
  zoomTo,
  type Part,
  type Sec,
  type Section,
  type Zoom,
} from "../../lib/tagging/mapCalc";

/** เวลาที่ชี้ กับความสูงจากขอบบนของกรอบแผนที่ · edge ยึดขอบบนของแถวแทนกลางแถว */
export type Aim = { t: number; y: number; edge?: boolean };

export function useMapZoom(scenes: Part[], base: Sec) {
  const [kept, setKept] = useState<{ zoom: Zoom; base: Sec }>({ zoom: { wide: base, focus: null }, base });
  // เปลี่ยนค่าตั้งต้น เห็นผลทันที
  if (kept.base !== base) setKept({ zoom: { wide: base, focus: null }, base });
  const zoom = useMemo(() => fitZoom(kept.zoom, scenes), [kept.zoom, scenes]),
    /** แผนที่บอกให้ว่าตอนนี้ดูอยู่ตรงไหน ซูมตรงนั้น */
    aimRef = useRef<() => Aim>(() => ({ t: 0, y: 0 })),
    /** วาดเสร็จแล้วแผนที่เลื่อนให้เวลานี้อยู่ที่ความสูงนี้ */
    anchorRef = useRef<Aim | null>(null);

  const go = useCallback((next: Zoom, was: Zoom, base: Sec, aim: Aim) => {
    if (next === was) return;
    anchorRef.current = aim;
    setKept({ zoom: next, base });
  }, []);
  return useMemo(
    () => ({
      zoom,
      sec: secOf(zoom),
      base,
      aimRef,
      anchorRef,
      /** dir 1 ละเอียดขึ้น -1 หยาบลง */
      by(dir: 1 | -1) {
        const aim = aimRef.current();
        go(zoomBy(zoom, dir, aim.t, base, scenes), zoom, base, aim);
      },
      to(sec: Sec, aim = aimRef.current()) {
        go(zoomTo(zoom, sec, aim.t, base, scenes), zoom, base, aim);
      },
      /** ขยายช่วงที่ย่ออยู่ เริ่มจากต้นช่วง */
      open(s: Section) {
        const aim = { t: s.from, y: aimRef.current().y };
        go(zoomBy({ wide: base, focus: null }, 1, s.from, base, scenes), zoom, base, aim);
      },
      fold: (aim = aimRef.current()) => go({ wide: base, focus: null }, zoom, base, aim),
      canIn: zoomBy(zoom, 1, zoom.focus?.from ?? 0, base, scenes) !== zoom,
      canOut: zoomBy(zoom, -1, 0, base, scenes) !== zoom,
    }),
    [zoom, base, scenes, go],
  );
}
export type MapZoom = ReturnType<typeof useMapZoom>;
