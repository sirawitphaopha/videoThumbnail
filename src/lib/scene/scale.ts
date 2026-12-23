/* ขีดเวลาใต้เส้นซูม กับเวลาที่ใช้ในหน้าฉาก (BUGS ข้อ 1112) · ฟังก์ชันล้วน ไม่แตะหน้าจอ */
import { clock } from "../../pages/framegrab/grabCalc";
import { marks, niceStep } from "../../pages/watch/timelineCalc";
import type { Framerate } from "../vidFrames";
import type { Frames } from "./strip";

/** ช่องละเฟรมกว้างอย่างน้อยเท่านี้ ขีดเป็นเลขเฟรมแทนเวลา เท่ากับที่ cellsOf แยกช่องละเฟรม */
export const SINGLE_PX = 34;
/** ป้ายห่างกันอย่างน้อยกี่จุด */
const LABEL_GAP = 90;
/** ใกล้ขอบกว่านี้ป้ายโดนตัด */
const LABEL_EDGE = 26;

/** 21:01.1 หนึ่งตำแหน่ง พอแยกฉากสั้น แต่ไม่ยาวจนอ่านยาก */
export const clock1 = (ms: number) => `${clock(ms, false)}.${Math.floor((Math.max(0, Math.round(ms)) % 1000) / 100)}`;

/** ความยาวฉาก ไม่ถึงวินาทีบอกเป็นเฟรม 0:00.0 ไม่บอกอะไร */
export const longText = (frames: number, ms: number, fine = false) =>
  ms < 1000 ? `${frames.toLocaleString("en-US")} เฟรม` : fine ? clock1(ms) : clock(ms, false);

/** ตำแหน่งของเวลาบนแกนเฟรม มีเศษได้ ขีดเวลาจึงห่างเท่ากันแม้ซูมจนหนึ่งเฟรมกว้างหลายสิบจุด */
function frameOfMs(ms: number, fr: Pick<Framerate, "timeAt" | "frameAt">): number {
  const f = fr.frameAt(ms),
    t0 = fr.timeAt(f);
  return f + (ms - t0) / Math.max(1, fr.timeAt(f + 1) - t0);
}

export type Mark = { x: number; text: string };
export function scaleOf(view: Frames, width: number, fr: Pick<Framerate, "timeAt" | "frameAt">): Mark[] {
  const span = view.b - view.a;
  if (span <= 0 || width <= 0) return [];
  const per = width / span,
    seen = (m: Mark) => m.x > LABEL_EDGE && m.x < width - LABEL_EDGE;
  if (per >= SINGLE_PX) {
    const every = [1, 2, 5].find((n) => n * per >= LABEL_GAP) ?? 10,
      out: Mark[] = [];
    // เลขอยู่กลางช่องของเฟรมนั้น
    for (let f = Math.ceil(view.a / every) * every; f < view.b; f += every)
      out.push({ x: (f + 0.5 - view.a) * per, text: f.toLocaleString("en-US") });
    return out.filter(seen);
  }
  const from = fr.timeAt(Math.floor(view.a)),
    to = fr.timeAt(Math.ceil(view.b)),
    fine = [200, 500].find((s) => (s / (to - from)) * width >= LABEL_GAP),
    step = fine ?? niceStep(to - from, width, LABEL_GAP);
  return marks(from, to, step)
    .map((ms) => ({ x: (frameOfMs(ms, fr) - view.a) * per, text: fine ? clock1(ms) : clock(ms, false) }))
    .filter(seen);
}
