/* ภาพที่วางทับตัวเล่นระหว่างลาก (BUGS ข้อ 1112) · ภาพตรงเฟรมก่อน ยังไม่มีใช้ภาพใกล้สุดที่ถอดไว้แล้ว
   ภาพใหม่ถอดเสร็จแล้วจึงสลับ ภาพเดิมอยู่จนถึงตอนนั้น จอไม่ว่างแม้เฟรมเดียว · ภาพที่ขอไว้ก่อนแต่มาทีหลังไม่ทับ */
import { useEffect, useRef, useState } from "react";
import { inApp } from "../../lib/api";
import { fileSec } from "../../lib/watchJob";
import { startTrick, trickPeek } from "../watch/peekCache";
import { filmLane, needOf, stageLane, useLane } from "./lanes";
import type { Stage } from "./useStage";

/** หน้าจำลองไม่มีตัวเล่นวาดภาพ ใช้ภาพนี้ตลอดเวลา */
const noPlayer = () => !inApp || !!(window as unknown as { __simView?: boolean }).__simView;

/** whole ถอดภาพทั้งเรื่องเบื้องหลังไว้ใช้ตอนลากด้วย · หน้าติดแท็กมีภาพของแผนที่อยู่แล้ว ไม่ถอดซ้ำ ไดรฟ์จะได้ว่างให้ GIF (BUGS ข้อ 1358)
    frame เลขเฟรมของภาพ · null คือภาพใกล้เคียงที่ใช้แทนระหว่างรอ */
export type Shot = { url: string; frame: number | null };

export function useShot({ w, fr, frame, aim }: Stage, active: boolean, whole: boolean): Shot | null {
  const on = active && !!fr && !!w.movie && (aim !== null || noPlayer()),
    [shot, setShot] = useState<Shot | null>(null),
    asked = useRef(0),
    shown = useRef(0);
  useLane(filmLane);
  useLane(stageLane);

  useEffect(() => {
    if (!w.movie || !active) return;
    stageLane.open(w.movie);
    if (whole) startTrick(w.movie);
  }, [w.movie, active, whole]);
  useEffect(() => {
    if (on) stageLane.want([needOf(frame, fr, w.table)]);
  }, [on, frame, fr, w.table]);

  const exact = on ? (stageLane.at(frame) ?? filmLane.at(frame)) : null,
    url = on
      ? (exact ??
        trickPeek(w.movie!, fileSec(w.table, fr.timeAt(frame))) ??
        filmLane.near(frame, Math.round(fr.value * 2)))
      : null,
    is = exact ? frame : null;
  useEffect(() => {
    if (!url) return;
    const my = ++asked.current,
      img = new Image();
    img.src = url;
    void img.decode().then(
      () => {
        if (my <= shown.current) return;
        shown.current = my;
        setShot({ url, frame: is });
      },
      () => {},
    );
  }, [url, is]);
  // เลิกลากแล้ว ลากครั้งหน้าไม่ขึ้นภาพของครั้งก่อน
  if (!on && shot) setShot(null);
  return on ? shot : null;
}
