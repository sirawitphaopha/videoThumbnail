/* ตัวคิดของจุดเริ่มกับจุดจบที่ตั้งตอนดูหนัง (BUGS ข้อ 1112 · แผน encode ชั้น 2.1) · ฟังก์ชันล้วน ไม่แตะหน้าจอ
   ช่วงจากสองจุดนี้ยาวเท่าไหร่ก็ได้ เพราะใช้จำฉาก · แตกเฟรมกับโหมดเลือกช่วงยังไม่เกิน 10 วินาทีตามเดิม */
import type { Framerate } from "../../lib/vidFrames";
import { clock, MAX_SPAN_MS, spanMs, type Range } from "../framegrab/grabCalc";

export type Side = "a" | "b";
/** จุดเดียวที่ตั้งไว้แล้ว ยังรออีกจุด */
export type Edge = { side: Side; n: number };
/** มีได้อย่างเดียว ครบสองจุดเป็น range ยังไม่ครบเป็น edge */
export type Marks = { range: Range | null; edge: Edge | null };

/** ตั้งจุดที่เฟรม n · จบก่อนเริ่มสลับให้เอง */
export function markAt({ range, edge }: Marks, side: Side, n: number): Marks {
  const alone: Marks = { range: null, edge: { side, n } };
  // ครบสองจุดแล้วตั้งจุดเริ่มเลยจุดจบ คือเริ่มฉากใหม่ · สลับแล้วจะได้ช่วงระหว่างสองฉาก ซึ่งไม่มีใครอยากได้
  if (range && side === "a" && n > range.b) return alone;
  const waiting = edge && edge.side !== side ? edge.n : null,
    other = range ? (side === "a" ? range.b : range.a) : waiting;
  return other === null ? alone : { range: { a: Math.min(n, other), b: Math.max(n, other) }, edge: null };
}

/** ความยาวเป็นคำ · ไม่ถึงนาทีบอกทศนิยมหนึ่งตำแหน่ง · ไม่ถึงวินาทีบอกสองตำแหน่ง ฉากเฟรมเดียวจึงไม่อ่านว่ายาวศูนย์ */
export function lengthText(ms: number): string {
  if (ms < 1000) return `${(ms / 1000).toFixed(2)} วินาที`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} วินาที`;
  return `${clock(ms, false)} ${ms < 3_600_000 ? "นาที" : "ชั่วโมง"}`;
}

/** 0:10 ถึง 0:20 · ฉากสั้นที่สองข้างอ่านได้เท่ากัน บอกถึงมิลลิวินาที */
export function spanText(from: number, to: number): string {
  const [a, b] = [clock(from, false), clock(to, false)];
  return a === b ? `${clock(from)} ถึง ${clock(to)}` : `${a} ถึง ${b}`;
}

/** เหตุผลที่แตกเฟรมช่วงนี้ไม่ได้ · แตกได้หรือยังไม่มีช่วงคืน null */
export function grabWhy(fr: Framerate | null, range: Range | null): string | null {
  const ms = fr && range ? spanMs(fr, range) : 0;
  if (ms <= MAX_SPAN_MS) return null;
  // เกินมาไม่กี่เฟรม ปัดขึ้น ไม่งั้นอ่านว่ายาว 10.0 ทั้งที่เพดานคือ 10
  return `ช่วงนี้ยาว ${lengthText(Math.ceil(ms / 100) * 100)} แตกเฟรมได้ไม่เกิน ${MAX_SPAN_MS / 1000} วินาที`;
}
