/* คำสั่งของหน้าดูหนัง ไปเวลา เล่นหยุด เดินทีละเฟรม ตั้งจุดเริ่มจุดจบของช่วง (BUGS ข้อ 170 ขั้น 3)
   แยกจาก useWatch.ts ตามตัวเฝ้าขนาดไฟล์ (ก้อนยาว 232 บรรทัด BUGS ข้อ 177.5) เนื้อโค้ดเดิมทุกบรรทัด ไม่มี hook เรียกตอนวาดได้ */
import type { MutableRefObject } from "react";
import { vidApi } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec, getWatch, setWatch, type useWatchSt } from "../../lib/watchJob";
import { capRange, DEFAULT_SPAN_MS, rangeOf, type Range } from "../framegrab/grabCalc";

export type WatchActIn = { w: ReturnType<typeof useWatchSt>; fr: Framerate | null; count: number; durMs: number; frame: number; opened: MutableRefObject<string | null>; opening: boolean };

export function watchActions({ w, fr, count, durMs, frame, opened, opening }: WatchActIn) {
  const ready = !!opened.current && !opening;
  const seekMs = (ms: number, exact = true) => {
    const t = w.table;
    if (!t || !fr) return;
    const m = Math.max(0, Math.min(durMs, ms));
    setWatch({ posMs: m, startMs: m });
    if (opened.current) void vidApi.watchSeek(fileSec(t, m), exact).catch(() => {});
  };
  const seekFrame = (n: number) => { if (fr) seekMs(fr.timeAt(Math.max(0, Math.min(count - 1, n)))); };
  const toggle = () => { if (!opened.current) return; const now = getWatch().playing; setWatch({ playing: !now }); void vidApi.watchPause(now).catch(() => {}); };
  const step = (dir: 1 | -1) => {
    if (!opened.current) return seekFrame(frame + dir);
    setWatch({ playing: false });
    void vidApi.watchStep(dir).catch(() => {});
  };
  const pause = () => { if (opened.current && getWatch().playing) { setWatch({ playing: false }); void vidApi.watchPause(true).catch(() => {}); } };
  /** ตั้งจุดเริ่มหรือจุดจบที่เฟรมนี้ · ยังไม่มีช่วง ตั้งช่วงรอบเฟรมนี้ (ย้อน 1 วินาที ไปข้างหน้า 4 วินาที) */
  const mark = (side: "a" | "b", n = frame) => {
    if (!fr || !count) return;
    const r = getWatch().range;
    let next: Range;
    // ยังไม่มีช่วง ตั้งจุดเริ่มได้ช่วง 5 วินาทีที่เริ่มตรงนี้ ตั้งจุดจบได้ช่วง 5 วินาทีที่จบตรงนี้ (ผู้ช่วยตรวจทาน ข้อ 7)
    const five = (a: number) => rangeOf(fr, count, fr.timeAt(a), fr.timeAt(a) + DEFAULT_SPAN_MS);
    if (!r) next = side === "a" ? five(n) : rangeOf(fr, count, fr.timeAt(n + 1) - DEFAULT_SPAN_MS, fr.timeAt(n + 1));
    else if (side === "a") next = n > r.b ? five(n) : capRange(fr, count, { a: n, b: r.b });
    else next = n < r.a ? rangeOf(fr, count, fr.timeAt(n + 1) - DEFAULT_SPAN_MS, fr.timeAt(n + 1)) : capRange(fr, count, { a: r.a, b: n });
    setWatch({ range: next, rangeMode: true });
  };
  return { ready, seekMs, seekFrame, toggle, step, pause, mark };
}
