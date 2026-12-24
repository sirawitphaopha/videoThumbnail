/* ตัวคิดของการรวมฉาก ลำดับ รอยต่อ จำนวนเฟรม ชื่อไฟล์ (BUGS ข้อ 1112) · ฟังก์ชันล้วน ไม่แตะหน้าจอ */
import type { CutPlan, SavedScene, SceneSeam } from "../api";
import { safeName } from "./animSpec";
import { FIRST_CURVE } from "./curves";

export const NO_SEAM: SceneSeam = { fade: 0, curve: FIRST_CURVE };
/** ยาวสุดที่ Rust รับ วินาที */
const LONGEST = 10;

/** ฉากของรหัสเหล่านี้ตามลำดับ · ฉากที่ถูกลบไปแล้วไม่อยู่ · ของเรื่องที่เปิดอยู่ใช้ items ซึ่งมีค่าที่เพิ่งแก้ */
export function among(ids: string[], all: SavedScene[] | null, items: SavedScene[]): SavedScene[] {
  const known = new Map([...(all ?? []), ...items].map((s) => [s.id, s]));
  return ids.flatMap((id) => known.get(id) ?? []);
}

/** ย้ายหนึ่งตัวไปอยู่ที่ to ที่เหลือเลื่อนตาม */
export function moved<T>(list: readonly T[], item: T, to: number): T[] {
  const rest = list.filter((x) => x !== item);
  rest.splice(to, 0, item);
  return rest;
}

/** รอยต่ออยู่กับที่ว่างระหว่างแถว ไม่ตามฉากไปตอนสลับลำดับ */
export const seamsOf = (joins: readonly SceneSeam[], scenes: number): SceneSeam[] =>
  Array.from({ length: Math.max(0, scenes - 1) }, (_, i) => joins[i] ?? NO_SEAM);

type Span = Pick<SavedScene, "from" | "to">;
/** เสียงเบาหรือดังได้นานสุดเท่าไหร่ที่รอยนี้ ไม่เกินครึ่งของฉากที่สั้นกว่า ฉากกลางมีทั้งช่วงดังขึ้นกับเบาลง */
export const seamCap = (a: Span, b: Span) =>
  Math.floor(Math.min(LONGEST, (a.to - a.from) / 2, (b.to - b.from) / 2) * 100) / 100;

export const framesIn = (s: Pick<SavedScene, "frames">) => s.frames[1] - s.frames[0] + 1;

/** ตัดแบบไม่เข้ารหัสใหม่แล้วจบช้ากว่าที่เลือกกี่เฟรม · เฟรม B ท้ายฉากต้องใช้เฟรมหลังมันถอดภาพ ปลายจึงเลื่อนไปจุดที่จบได้ */
export const lateBy = (s: Span & Pick<SavedScene, "frames">, plan: Pick<CutPlan, "end">) =>
  Math.max(0, Math.round((plan.end - s.to) * (framesIn(s) / (s.to - s.from))));

/** fps เฟรมเรตของหนังที่ฉากนั้นอยู่ */
export type Part = { frames: number; seconds: number; fps: number };
/** เฟรมของไฟล์ที่เข้ารหัสใหม่ · เฟรมเรตเท่ากันหมดคือผลรวมของเฟรมในฉาก ไม่เท่ากันต้องแทรกหรือทิ้งเฟรม จึงบอกได้แค่ใกล้เคียง */
export function framesAt(parts: Part[], fps: number): { frames: number; exact: boolean } {
  const exact = parts.every((p) => Math.abs(p.fps - fps) < 0.001);
  return { frames: parts.reduce((n, p) => n + (exact ? p.frames : Math.round(p.seconds * fps)), 0), exact };
}

/** ชื่อที่ตั้งให้ก่อน เรื่องเดียวใช้ชื่อเรื่อง */
export function joinName(titles: string[]): string {
  const films = new Set(titles);
  return films.size === 1
    ? safeName(`${titles[0]} รวม ${titles.length} ฉาก`)
    : `รวม ${titles.length} ฉากจาก ${films.size} เรื่อง`;
}

/** 5.83 ไม่มีศูนย์ท้าย */
export const seconds2 = (v: number) => String(+v.toFixed(2));
