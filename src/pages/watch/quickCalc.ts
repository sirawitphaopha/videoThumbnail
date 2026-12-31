/* ตัวคิดของปุ่มเลือกฉาก ท่า และเสร็จในแถบล่างของหน้าดูหนัง (BUGS ข้อ 1458) · ฟังก์ชันล้วน เวลาเป็นวินาทีในไฟล์ */
import type { SavedScene, TagPin, TagSpan } from "../../lib/api";
import { pinName } from "../../lib/tagging/pins";

/** หมุดห่างจากภาพที่เห็นไม่เกินเท่านี้ ถือว่าอยู่ตรงนี้ */
const NEAR_SEC = 2,
  /** ปลายต่างกันไม่ถึงเท่านี้คือช่วงเดียวกัน */
  SAME_SEC = 0.1;

export const pinsAt = (pins: readonly TagPin[], sec: number) => pins.filter((p) => Math.abs(p.at - sec) < NEAR_SEC);

/** หนึ่งแถวในรายการ กดแล้วไปที่ from ตรงกับเวลาที่เขียนในแถว (BUGS ข้อ 1461) · name ว่างคือฉากที่ยังไม่ได้ตั้งชื่อ */
export type Spot = { id: string; name: string; from: number; to: number } & (
  { kind: "scene"; scene: SavedScene } | { kind: "pose" | "act"; span: TagSpan } | { kind: "pin"; pin: TagPin }
);
type Film = { scenes: readonly SavedScene[]; spans: readonly TagSpan[]; pins: readonly TagPin[] };

/** ฉากที่จำไว้ ท่า การกระทำ และฉากเสร็จของเรื่อง เรียงตามเวลา · poseName ชื่อท่าที่ผู้ใช้ตั้งเอง */
export function spotsOf({ scenes, spans, pins }: Film, poseName: (pose: string) => string): Spot[] {
  const list: Spot[] = [
    ...scenes.map((scene): Spot => ({
      kind: "scene",
      id: scene.id,
      name: scene.name,
      from: scene.from,
      to: scene.to,
      scene,
    })),
    ...spans.map((span): Spot => ({
      kind: span.kind,
      id: span.id,
      name: span.kind === "pose" ? poseName(span.name) : span.name,
      from: span.from,
      to: span.to,
      span,
    })),
    ...pins.map((pin): Spot => ({
      kind: "pin",
      id: pin.id,
      name: pinName(pin),
      from: pin.at,
      to: pin.end ?? pin.at,
      pin,
    })),
  ];
  return list.sort((a, b) => a.from - b.from || a.to - b.to);
}

/** ช่วงหนึ่งช่วง กับทุกอย่างที่เก็บไว้ในช่วงนั้น เสร็จ ท่า การกระทำ แล้วฉาก (BUGS ข้อ 1469)
    ช่วงที่มีแต่การกระทำไม่นับ หน้าติดแท็กติดไว้ได้หลายร้อยช่วง */
export type Group = { id: string; from: number; to: number; items: Spot[] };
const TURN: Spot["kind"][] = ["pin", "pose", "act", "scene"];
const same = (a: Spot | Group, b: Spot) => Math.abs(a.from - b.from) < SAME_SEC && Math.abs(a.to - b.to) < SAME_SEC;
/** spots เรียงตามเวลามาแล้ว */
export function groupsOf(spots: readonly Spot[]): Group[] {
  const out: Group[] = [];
  for (const s of spots) {
    const g = out.find((x) => same(x, s));
    if (g) g.items.push(s);
    else out.push({ id: s.id, from: s.from, to: s.to, items: [s] });
  }
  for (const g of out) g.items.sort((a, b) => TURN.indexOf(a.kind) - TURN.indexOf(b.kind));
  return out.filter((g) => g.items.some((s) => s.kind !== "act"));
}

/** อยู่ห่างต้นช่วงไม่ถึงเท่านี้ ย้อนไปช่วงก่อนหน้า ห่างกว่านั้นกลับต้นช่วงที่ดูอยู่ */
const BACK_SEC = 1;
/** ช่วงที่เก็บไว้ถัดไปหรือก่อนหน้า (BUGS ข้อ 1470) */
export const stepGroup = (groups: readonly Group[], sec: number, dir: 1 | -1): Group | null =>
  (dir > 0 ? groups.find((g) => g.from > sec + SAME_SEC / 2) : groups.filter((g) => g.from < sec - BACK_SEC).at(-1)) ??
  null;

/** แคบกว่านี้มองไม่เห็นบนเส้นเวลา */
const SPAN_MIN = 3;
/** หมุดเวลาเดียวกับหมุดที่เป็นช่วงซึ่งมีความยาวต่อท้าย กว้างกี่จุด */
const PIN_W = { dot: 16, span: 48 };
export type PinMark = { pin: TagPin; left: number; width: number; x: number; size: number };
/** ที่ของฉากเสร็จบนเส้นเวลากว้าง width จุด · left กับ width แถบตามช่วงจริง · x ซ้ายของหมุดที่กว้าง size หมุดที่ชนกันขยับออกข้าง ๆ (BUGS ข้อ 1464) */
export function pinMarks(pins: readonly TagPin[], startMs: number, durMs: number, width: number): PinMark[] {
  if (width <= 0 || durMs <= 0) return [];
  const at = (sec: number) => Math.min(width, Math.max(0, ((sec * 1000 + startMs) / durMs) * width)),
    marks = [...pins]
      .sort((a, b) => a.at - b.at)
      .map((pin): PinMark => {
        const from = at(pin.at),
          long = Math.max(SPAN_MIN, at(pin.end ?? pin.at) - from),
          left = Math.min(from, width - long),
          size = pin.end === null ? PIN_W.dot : PIN_W.span;
        return { pin, left, width: long, x: left + long / 2 - size / 2, size };
      });
  // ดันไปทางขวาก่อน ที่เลยปลายเส้นดันกลับมาทางซ้าย
  let edge = 0;
  for (const m of marks) edge = (m.x = Math.max(m.x, edge)) + m.size;
  edge = width;
  for (const m of [...marks].reverse()) edge = m.x = Math.min(m.x, edge - m.size);
  return marks;
}
