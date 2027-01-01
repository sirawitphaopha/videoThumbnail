/* เลขเฟรมของช่วงกับหมุดตามไฟล์ที่เปิดอยู่ (BUGS ข้อ 1526)
   เรื่องเดียวกันเก็บไว้สองไฟล์ เฟรมเรตไม่เท่ากันแต่ยาวเท่ากัน ใช้แท็กเล่มเดียวกัน · วินาทีคือของจริง เลขเฟรมเป็นของไฟล์ที่ติดไว้
   ต่างไม่เกินหนึ่งเฟรมคือปัดเศษ ไม่แตะ รอยต่อของท่าที่อยู่ติดกันจะได้ไม่ขยับ */
import type { TagBody, TagPin, TagSpan } from "../api";

/** เฟรมที่เริ่มตรงวินาทีนี้ในไฟล์ที่เปิด */
export type FrameAt = (sec: number) => number;
const off = (a: number, b: number) => Math.abs(a - b) > 1;

export function refitSpan(s: TagSpan, at: FrameAt): TagSpan {
  const a = at(s.from),
    b = Math.max(a + 1, at(s.to));
  return off(a, s.frames[0]) || off(b - 1, s.frames[1]) ? { ...s, frames: [a, b - 1] } : s;
}
const refitPin = (p: TagPin, at: FrameAt): TagPin => (off(at(p.at), p.frame) ? { ...p, frame: at(p.at) } : p);

/** ตรงอยู่แล้วคืนก้อนเดิม */
function all<T>(list: T[], fit: (one: T) => T): T[] {
  const next = list.map(fit);
  return next.some((one, i) => one !== list[i]) ? next : list;
}
export const refitSpans = (spans: TagSpan[], at: FrameAt) => all(spans, (s) => refitSpan(s, at));
export const refitPins = (pins: TagPin[], at: FrameAt) => all(pins, (p) => refitPin(p, at));

/** แก้บนเลขเฟรมของไฟล์ที่เปิด · ไม่ได้แก้อะไรคืนก้อนที่อยู่ในไฟล์แท็ก ไม่บันทึก */
export function changeHere(now: TagBody, at: FrameAt, change: (here: TagBody) => TagBody): TagBody {
  const spans = refitSpans(now.spans, at),
    pins = refitPins(now.pins, at),
    here = spans === now.spans && pins === now.pins ? now : { ...now, spans, pins },
    next = change(here);
  return next === here ? now : next;
}
