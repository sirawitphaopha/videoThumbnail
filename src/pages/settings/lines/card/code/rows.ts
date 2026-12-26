/* แถวของโค้ดที่เห็นบนจอ กรองเฉพาะโค้ดหรือความเห็น บีบอัด พับก้อน และตัดตามที่พิมพ์ไปแล้วตอนเล่น ฟังก์ชันล้วน (BUGS ข้อ 1225.7) */
import type { Only } from "../cardData";
import { compact, said, type Row } from "./compact";
import { foldsOf, type Folds } from "./folds";
import type { Bit } from "./ink";

/** [เลขบรรทัดในไฟล์จริง เริ่มจาก 0, ข้อความกับสี] */
export type Line = [number, Bit[]];

/** นับแบบเดียวกับแถบข้างในมีอะไร บรรทัดที่มีโค้ดแล้วมีความเห็นต่อท้ายเป็นโค้ด บรรทัดว่างไม่ขึ้นทั้งสองแบบ */
function pick(lines: Bit[][], only: Only): Row[] {
  return lines.flatMap((bits, i): Row[] => {
    if (!only) return [{ no: i, last: i, bits }];
    const code = bits.filter(([k]) => k !== "c"),
      isCode = code.some(([, s]) => s.trim());
    if (only === "code") return isCode ? [{ no: i, last: i, bits: code }] : [];
    return !isCode && said(bits).trim() ? [{ no: i, last: i, bits }] : [];
  });
}

/** กรองก่อนแล้วค่อยบีบ ก้อนที่เคยมีความเห็นหรือบรรทัดว่างคั่นจึงรวมกันได้ */
export function rowsOf(lines: Bit[][], only: Only, pack: boolean, ext: string): Row[] {
  const rows = pick(lines, only);
  if (!pack) return rows;
  return compact(
    rows.map((x) => x.bits),
    ext,
  ).map((x) => ({ ...x, no: rows[x.no]?.no ?? x.no, last: rows[x.last]?.last ?? x.last }));
}

/** ก้อนที่พับได้ หาจากแถวที่เห็น แล้วแปลงกลับเป็นเลขบรรทัดของไฟล์จริง */
export const foldRows = (rows: Row[]): Folds =>
  new Map(
    [...foldsOf(rows.map((x) => said(x.bits)).join("\n"))].flatMap(([a, b]): [number, number][] => {
      const from = rows[a],
        to = rows[b];
      return from && to ? [[from.no, to.last]] : [];
    }),
  );

/** แถวที่เหลือหลังพับก้อนใน shut */
export function openRows(rows: Row[], folds: Folds, shut: Iterable<number>): Line[] {
  const gone = new Set<number>();
  for (const from of shut) for (let i = from + 1; i <= (folds.get(from) ?? from); i++) gone.add(i);
  return rows.flatMap((x): Line[] => (gone.has(x.no) ? [] : [[x.no, x.bits]]));
}

/** จำนวนตัวอักษรที่ต้องพิมพ์ตอนเล่น */
export const sizeOf = (lines: Line[]) => lines.reduce((n, [, b]) => n + said(b).length + 1, 0);

/** เหลือเท่าที่พิมพ์ไปแล้ว at ตัวอักษร สีของคำไม่เปลี่ยนระหว่างพิมพ์ */
export function typedTo(lines: Line[], at: number): Line[] {
  const out: Line[] = [];
  let left = at;
  for (const [no, bits] of lines) {
    if (left < 0) break;
    const part: Bit[] = [];
    for (const [k, s] of bits) {
      if (left > 0) part.push([k, s.slice(0, left)]);
      left -= s.length;
    }
    out.push([no, part]);
    left -= 1;
  }
  return out;
}

/** บรรทัดความเห็นที่ติดกันบนหัวไฟล์ ข้ามบรรทัดคำสั่งเครื่องอย่าง #! กับ "use strict" */
export function headLines(lines: Bit[][]): Bit[][] {
  const text = lines.map((b) => said(b).trim());
  let from = 0;
  while (from < lines.length && (!text[from] || /^(#!|"use strict")/.test(text[from] ?? ""))) from++;
  let to = from;
  while (lines[to]?.length && lines[to]?.every(([k, s]) => k === "c" || !s.trim())) to++;
  return lines.slice(from, to);
}
