/* สีของช่วงบนช่องแผนที่ภาพ (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.43) · ฟังก์ชันล้วน ตำแหน่งเป็นส่วนของความกว้างช่อง 0 ถึง 1 */
import type { TagSpan } from "../api";
import { mainPose } from "../scene/adultTags";
import type { Cell, Row, Span } from "./mapCalc";
import { poseColor } from "./poseColors";

/** color null คือการกระทำ */
export type Bit = { id: string; left: number; wide: number; color: string | null };
/** name ท่าที่เริ่มในช่องนี้ */
export type CellMarks = { bits: Bit[]; name: { text: string; color: string } | null };

/** ช่องแคบกว่าเวลาของช่วง ยังเห็นเป็นขีด */
const THIN = 0.04;

function bitOf(c: Cell, s: TagSpan): Bit | null {
  const long = c.to - c.from,
    left = Math.max(0, (s.from - c.from) / long),
    right = Math.min(1, (s.to - c.from) / long);
  if (long <= 0 || s.to <= c.from || s.from >= c.to) return null;
  const wide = Math.max(THIN, right - left);
  return { id: s.id, left: Math.min(left, 1 - wide), wide, color: s.kind === "pose" ? poseColor(s.name) : null };
}

/** แต่ละช่องของแถว · ไม่มีช่วงไหนอยู่ในแถวนี้คืน null */
export function marksOf(row: Row, spans: readonly TagSpan[]): (CellMarks | null)[] | null {
  if (row.kind === "head") return null;
  const near = spans.filter((s) => s.to > row.from && s.from < row.to);
  if (!near.length) return null;
  return row.cells.map((c) => {
    const bits = near.map((s) => bitOf(c, s)).filter((b) => b !== null),
      first = near.find((s) => s.kind === "pose" && s.from >= c.from && s.from < c.to);
    return bits.length
      ? { bits, name: first ? { text: mainPose(first.name), color: poseColor(first.name) } : null }
      : null;
  });
}

/** ช่องแรกกับช่องสุดท้ายของแถวที่อยู่ในช่วงที่เลือก · ไม่มีคืน null */
export function coverOf(row: Row, range: Span | null): [number, number] | null {
  if (!range || row.kind === "head" || range.to <= row.from || range.from >= row.to) return null;
  const hit = (c: Cell) => c.from < range.to - 1e-3 && c.to > range.from + 1e-3,
    first = row.cells.findIndex(hit);
  // ช่องเรียงตามเวลา ที่โดนจึงติดกันเสมอ
  return first < 0 ? null : [first, first + row.cells.filter(hit).length - 1];
}

/** ลากจากช่องหนึ่งไปอีกช่อง ได้ตั้งแต่ต้นช่องแรกถึงท้ายช่องสุดท้าย ลากย้อนก็ได้ */
export const spanCells = (x: Cell, y: Cell): Span => ({ from: Math.min(x.from, y.from), to: Math.max(x.to, y.to) });

/** ชื่อท่าใส่ในช่องกว้างเท่านี้พอไหม ตัวละราวหกจุด มีขอบข้างละห้า */
export const nameFits = (text: string, cellWidth: number) => text.length * 6.1 + 10 <= cellWidth;
