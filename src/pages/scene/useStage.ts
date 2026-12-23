/* ภาพใหญ่ของหน้าฉาก ยืมตัวเล่นตัวเดียวกับหน้าดูหนัง (useWatch) ที่เก็บเดียวกัน กลับไปแล้วอยู่เวลาเดิม (BUGS ข้อ 1112)
   ระหว่างลาก บนจอเป็นเฟรมที่ลากอยู่ (aim) ใช้ภาพเล็กขึ้นก่อน · หยุดหรือช้าลงจึงสั่งตัวเล่น
   ตัวเล่นวางภาพของเฟรมนั้นเสร็จแล้วค่อยเอาภาพเล็กออก เลขเฟรมกับภาพจึงตรงกันเสมอ */
import { useEffect, useRef, useState } from "react";
import { sceneApi } from "../../lib/api";
import type { Frames } from "../../lib/scene/strip";
import { useWatch } from "../watch/useWatch";
import { getSpeed } from "../watch/speed";
import { has } from "./sceneCalc";

/** ลากช้าลงเท่านี้จึงสั่งตัวเล่นไปเฟรมนั้น */
const SLOW_MS = 140;
const POLL_MS = 50;
const sleep = (ms: number) => new Promise((go) => setTimeout(go, ms));

export function useStage(active: boolean) {
  const play = useWatch(active),
    [aim, setAim] = useState<number | null>(null),
    turn = useRef(0),
    slow = useRef(0),
    live = useRef(play);
  // ตัวจับเวลากับตัวรอเรียกคำสั่งของรอบวาดล่าสุด
  // oxlint-disable-next-line react/refs -- อ่านนอกการวาดเท่านั้น
  live.current = play;

  /** ให้ภาพเป็นเฟรมนี้ระหว่างลาก */
  const show = (frame: number) => {
    turn.current++;
    live.current.pause();
    setAim(frame);
    clearTimeout(slow.current);
    slow.current = window.setTimeout(() => live.current.seekFrame(frame), SLOW_MS);
  };
  /** ไปเฟรมนี้แล้วอยู่ตรงนั้น */
  const land = async (frame: number) => {
    const my = ++turn.current;
    clearTimeout(slow.current);
    setAim(frame);
    live.current.seekFrame(frame);
    for (let i = 0; i < 80; i++) {
      await sleep(POLL_MS);
      if (my !== turn.current) return;
      if (!(await sceneApi.seeking().catch(() => false))) break;
    }
    if (my === turn.current) setAim(null);
  };
  useEffect(() => () => clearTimeout(slow.current), []);

  return { ...play, aim, frame: aim ?? play.frame, show, land };
}
export type Stage = ReturnType<typeof useStage>;

/** เล่นวนในฉาก · ถามเวลาตัวเล่นทุก 80 มิลลิวินาที จึงนับถอยหลังช่วงท้ายเอง ไม่งั้นเลยไปเห็นภาพของฉากถัดไป */
export function useSceneLoop(stage: Stage, range: Frames | null, on: boolean) {
  const { w, fr, frame, seekFrame } = stage,
    end = fr && range ? fr.timeAt(range.b) : 0,
    inside = !!range && has(range, frame),
    // ฉากไม่กี่เฟรมวนไม่ทัน
    worth = !!range && range.b - range.a > 3,
    first = range?.a ?? 0,
    back = useRef(seekFrame),
    /** รอบก่อนยังอยู่ในฉาก เครื่องสะดุดจนเลยท้ายฉากไปแล้วก็ยังวนกลับ */
    was = useRef(false);
  // oxlint-disable-next-line react/refs -- อ่านในตัวจับเวลาเท่านั้น
  back.current = seekFrame;
  useEffect(() => {
    const slipped = was.current && !inside && w.posMs >= end;
    was.current = inside && w.playing;
    if (!on || !w.playing || !worth || !(inside || slipped)) return;
    const left = (end - w.posMs) / getSpeed();
    if (left > 200) return;
    const id = setTimeout(() => back.current(first), Math.max(0, left - 10));
    return () => clearTimeout(id);
  }, [on, w.playing, w.posMs, inside, worth, end, first]);
}
