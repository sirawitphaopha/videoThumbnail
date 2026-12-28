/* เล่นพิมพ์โค้ดให้ดูตั้งแต่บรรทัดแรก พักได้ หยุดได้ เปลี่ยนไฟล์แล้วเลิกเอง (BUGS ข้อ 1225.7) */
import { useEffect, useMemo, useState } from "react";
import { sizeOf, typedTo, type Line } from "./rows";

/** พิมพ์ทุกกี่มิลลิวินาที */
const TICK = 30;
/** พิมพ์ทีละกี่ตัว ไฟล์ยาวเร็วขึ้นเอง จบในราวครึ่งนาที */
const rate = (size: number) => Math.max(4, Math.round(size / (30_000 / TICK)));
const OFF = { p: "", at: -1, run: false };

/** shown แท็บโค้ดเปิดอยู่ไหม สลับไปแท็บอื่นแล้วพักไว้ กลับมาพิมพ์ต่อ */
export function usePlay(p: string, lines: Line[], shown: boolean) {
  /** at พิมพ์ไปถึงตัวที่เท่าไหร่ */
  const [play, setPlay] = useState(OFF);
  const on = play.p === p && play.at >= 0,
    run = on && play.run && shown,
    size = useMemo(() => sizeOf(lines), [lines]);
  const typed = useMemo(() => (on ? typedTo(lines, play.at) : lines), [lines, on, play.at]);
  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => setPlay((x) => (x.at >= size ? OFF : { ...x, at: x.at + rate(size) })), TICK);
    return () => clearInterval(t);
  }, [run, size]);
  return {
    on,
    run,
    at: play.at,
    shown: typed,
    toggle: () => setPlay(on ? { ...play, run: !play.run } : { p, at: 0, run: true }),
    stop: () => setPlay(OFF),
  };
}
