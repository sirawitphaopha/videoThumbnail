/* ช่วงใหม่ที่ยังไม่ได้ใส่ท่า สร้างกี่ช่วงก็อยู่ครบจนกว่าจะใส่ท่าหรือกดเอาออก (BUGS ข้อ 1350) · ฟังก์ชันล้วน */
import type { TagSpan } from "../api";
import type { Frames } from "../scene/strip";
import type { Span } from "./mapCalc";
import { framesIn, sameFrames } from "./spans";

/** r null คือลากมาจากแผนที่ก่อนตารางเฟรมมา รอแปลงเป็นเฟรม (useDock.ts) */
export type Fresh = Span & { r: Frames | null };
export type Draft = Fresh & { id: string };
/** sel เลขของช่วงที่เลือกอยู่ เป็นช่วงที่ติดไว้แล้วหรือช่วงใหม่ก็ได้ */
export type Picked = { sel: string | null; drafts: readonly Draft[] };
export const NOTHING: Picked = { sel: null, drafts: [] };

/** เลือกช่วงอื่น · ช่วงใหม่ที่ใส่การกระทำไปแล้วเป็นช่วงที่ติดไว้แล้ว ไม่ต้องค้างซ้ำ */
export function pickIn(now: Picked, id: string | null, spans: readonly TagSpan[]): Picked {
  if (id === now.sel) return now;
  const used = (d: Draft) => d.id === now.sel && !!d.r && spans.some((s) => sameFrames(framesIn(s), d.r!));
  return { sel: id, drafts: now.drafts.filter((d) => !used(d)) };
}
/** ช่วงใหม่ไม่ซ้อนกันเลย win ชนะ ช่วงอื่นหดมาชนขอบ โดนคาดกลางแบ่งเป็นสอง โดนคลุมมิดหายไป กฎเดียวกับช่วงที่ใส่ท่าแล้ว (BUGS ข้อ 1367)
    ยังไม่รู้ขอบเฟรมไม่ตัด รอแปลงเป็นเฟรมก่อน */
function clearOf(drafts: readonly Draft[], win: Draft): Draft[] {
  const w = win.r;
  if (!w) return [...drafts];
  return drafts.flatMap((d) => {
    const { r } = d;
    if (d.id === win.id || !r || r.b <= w.a || r.a >= w.b) return [d];
    const left = r.a < w.a && { ...d, to: win.from, r: { a: r.a, b: w.a } },
      right = r.b > w.b && { ...d, from: win.to, r: { a: w.b, b: r.b } };
    // ท่อนขวาเป็นช่วงของตัวเอง เลขจึงต้องไม่ซ้ำท่อนซ้าย
    return [left, right && { ...right, id: left ? `${d.id}>${win.id}` : d.id }].filter((x) => x !== false);
  });
}
/** ช่วงใหม่อีกช่วง เลือกให้เลย */
export function addDraft(now: Picked, d: Draft, spans: readonly TagSpan[]): Picked {
  const { drafts } = pickIn(now, d.id, spans);
  return { sel: d.id, drafts: [...clearOf(drafts, d), d] };
}
export const fitDraft = (now: Picked, id: string, to: Fresh): Picked => ({
  ...now,
  drafts: clearOf(
    now.drafts.map((d) => (d.id === id ? { ...to, id } : d)),
    { ...to, id },
  ),
});
/** เอาช่วงใหม่นี้ออก แล้วเลือก next · ไม่ส่งคืออยู่ที่เดิม ถ้าช่วงที่เลือกคือช่วงที่เอาออกก็ไม่ได้เลือกอะไร */
export const dropDraft = (now: Picked, id: string, next = now.sel === id ? null : now.sel): Picked => ({
  sel: next,
  drafts: now.drafts.filter((d) => d.id !== id),
});
/** หน้าตาเดียวกับช่วงที่ติดไว้ ใช้วาดบนแผนที่กับเดินช่วงก่อนหน้าถัดไป */
export const asSpan = (d: Draft, kind: TagSpan["kind"]): TagSpan => ({
  id: d.id,
  kind,
  name: "",
  from: d.from,
  to: d.to,
  frames: d.r ? [d.r.a, d.r.b - 1] : [0, 0],
  liked: false,
  cast: [],
});
