/* คำสั่งของหน้าดูหนัง ไปเวลา เล่นหยุด เดินทีละเฟรม ตั้งจุดเริ่มจุดจบของฉาก (BUGS ข้อ 170 ขั้น 3 · 1112)
   แยกจาก useWatch.ts ตามตัวเฝ้าขนาดไฟล์ (ก้อนยาว 232 บรรทัด BUGS ข้อ 177.5) เนื้อโค้ดเดิมทุกบรรทัด ไม่มี hook เรียกตอนวาดได้ */
import type { MutableRefObject } from "react";
import { vidApi } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec, getWatch, setWatch, type useWatchSt } from "../../lib/watchJob";
import { getWatchPrefs } from "../../lib/watchPrefs";
import { keyFrom } from "./keyJump";
import { seekPlayer } from "./playerClock";
import { markAt, type Side } from "./sceneMarkCalc";

export type WatchActIn = {
  w: ReturnType<typeof useWatchSt>;
  fr: Framerate | null;
  count: number;
  durMs: number;
  frame: number;
  opened: MutableRefObject<string | null>;
  opening: boolean;
};

export function watchActions({ w, fr, count, durMs, frame, opened, opening }: WatchActIn) {
  const ready = !!opened.current && !opening;
  const seekMs = (ms: number, exact = true) => {
    if (!w.movie || durMs <= 0) return;
    const m = Math.max(0, Math.min(durMs, ms));
    setWatch({ posMs: m, startMs: m });
    if (opened.current) void seekPlayer(fileSec(w.table, m), exact);
  };
  const seekFrame = (n: number) => {
    if (fr) seekMs(fr.timeAt(Math.max(0, Math.min(count - 1, n))));
  };
  const toggle = () => {
    if (!opened.current) return;
    const now = getWatch().playing;
    setWatch({ playing: !now });
    void vidApi.watchPause(now).catch(() => {});
  };
  const step = (dir: 1 | -1) => {
    if (!opened.current) return seekFrame(frame + dir);
    setWatch({ playing: false });
    void vidApi.watchStep(dir).catch(() => {});
  };
  /** ข้ามเป็นวินาทีตามค่าตั้งการเล่นวิดีโอ · กดรัวต่อจากเวลาล่าสุดที่สั่ง ไม่รอหน้าจอวาด */
  const skip = (dir: 1 | -1) => seekMs(getWatch().posMs + dir * getWatchPrefs().seekSec * 1000);
  const toKey = (dir: 1 | -1) => {
    const n = keyFrom(w.table?.keys ?? [], frame, dir, getWatch().playing ? Math.round((fr?.value ?? 24) / 2) : 0);
    if (n !== null) seekFrame(n);
  };
  const pause = () => {
    if (opened.current && getWatch().playing) {
      setWatch({ playing: false });
      void vidApi.watchPause(true).catch(() => {});
    }
  };
  /** ตั้งจุดเริ่มหรือจุดจบของฉากที่เฟรมนี้ ไม่เปิดโหมดเลือกช่วง เส้นเวลายังกดไปที่อื่นได้ระหว่างหาจุดจบ (BUGS ข้อ 1112) */
  const mark = (side: Side, n = frame) => {
    if (fr && count) setWatch(markAt(getWatch(), side, n));
  };
  return { ready, seekMs, seekFrame, toggle, step, skip, toKey, pause, mark };
}
