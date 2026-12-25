/* เล่นเฉพาะช่วง รอบเดียวแล้วหยุด หรือวนจนกว่าจะกดหยุด (BUGS ข้อ 1230) · ใช้ทั้งช่วงที่เลือกกับหมุดฉากเสร็จ
   ผู้ใช้เลื่อนไปดูที่อื่น เลิกเล่นเฉพาะช่วงให้เอง */
import { useEffect, useMemo, useState } from "react";
import { useLatestRef } from "../../lib/useLatestRef";
import type { Frames } from "../../lib/scene/strip";
import { getSpeed } from "../watch/speed";
import { useSceneLoop, type Stage } from "../scene/useStage";

/** ห่างช่วงเกินนี้คือเลื่อนไปที่อื่น · ที่ 16 เท่าถามเวลาแต่ละครั้งห่างกันราว 31 เฟรม */
const AWAY = 48;
/** r null ใช้ช่วงที่เลือกอยู่ตอนนี้ ลากปลายระหว่างวนแล้ววนตามปลายใหม่ */
type Run = { loop: boolean; r: Frames | null };

export function usePlayRange(stage: Stage, range: Frames | null, active: boolean) {
  const [run, setRun] = useState<Run | null>(null),
    { w, fr, frame } = stage,
    r = run ? (run.r ?? range) : null,
    once = !!run && !run.loop;
  if (run && (!r || !active || frame < r.a - AWAY || frame > r.b + AWAY)) setRun(null);
  useSceneLoop(stage, r, !!run?.loop && active);

  const end = fr && r ? fr.timeAt(r.b) : 0,
    last = r ? r.b - 1 : 0,
    live = useLatestRef({ stage, range });
  useEffect(() => {
    if (!once || !w.playing) return;
    const left = (end - w.posMs) / getSpeed();
    if (left > 200) return;
    const id = setTimeout(
      () => {
        const { stage: s } = live.current;
        s.pause();
        s.seekFrame(last);
        setRun(null);
      },
      Math.max(0, left - 10),
    );
    return () => clearTimeout(id);
  }, [once, w.playing, w.posMs, end, last, live]);

  const calls = useMemo(() => {
    const go = (next: Run) => {
      const { stage: s, range: now } = live.current,
        to = next.r ?? now;
      if (!to) return;
      s.seekFrame(to.a);
      if (!s.w.playing) s.toggle();
      setRun(next);
    };
    return {
      /** เล่นช่วงที่เลือกอยู่ */
      span: (loop: boolean) => go({ loop, r: null }),
      /** เล่นช่วงนี้รอบเดียวแล้วหยุดที่เฟรมสุดท้าย */
      once: (r: Frames) => go({ loop: false, r }),
      stop: () => {
        live.current.stage.pause();
        setRun(null);
      },
    };
  }, [live]);
  /** own เล่นช่วงที่เลือกอยู่ ไม่ใช่ช่วงที่ชิ้นอื่นสั่ง */
  const on = run ? (run.loop ? ("loop" as const) : ("once" as const)) : null,
    own = !!run && !run.r;
  return useMemo(() => ({ ...calls, on, own }), [calls, on, own]);
}
export type PlayRange = ReturnType<typeof usePlayRange>;
