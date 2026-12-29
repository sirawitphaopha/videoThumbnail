/* จัดกล่องลงชั้น กล่องไหนอยู่แถวไหน ห่างซ้ายกี่เซนติเมตร ป้ายคั่นอยู่ตรงไหน (BUGS ข้อ 1382)
   ตัวคิดล้วน ไม่เกี่ยวกับหน้าจอ · กลุ่มสั้นวางต่อกันในแถวเดียว ไม่ขึ้นแถวใหม่ทุกกลุ่ม ชั้นจะได้ไม่โล่ง */

import { CASE, SHELF } from "./dvdModel";

/** กล่องหนา 1.4 cm เว้นช่องลมบาง ๆ · ป้ายคั่นหนา 0.32 cm มีที่ว่างก่อนถึงกล่องแรก */
export const PITCH = 1.46;
export const DIVIDER = 0.62;
/** ป้ายได้ที่อย่างน้อยเท่านี้ กลุ่มที่มีกล่องใบสองใบชื่อยังอ่านออก */
export const SIGN = 6.4;

export type Slot = { index: number; row: number; x: number };
/** sub ชื่ออีกภาษา ขึ้นต่อท้ายเมื่อป้ายกว้างพอ */
export type Sign = { label: string; sub?: string; count: number; row: number; x: number; width: number };
export type Layout = { slots: Slot[]; signs: Sign[]; rows: number };

/** labels ชื่อกลุ่มของกล่องแต่ละใบตามลำดับบนชั้น ว่างทั้งหมดคือไม่มีป้ายคั่น · x คือกลางกล่องนับจากขอบซ้าย
    กลุ่มที่ล้นไปแถวใหม่มีป้ายซ้ำที่หัวแถว จะได้รู้ว่ายังเป็นค่ายเดิม · width ของป้ายคือที่ที่กล่องกลุ่มนั้นกินในแถวนั้น */
export function arrange(labels: readonly string[], width: number): Layout {
  const slots: Slot[] = [],
    signs: Sign[] = [];
  const total = new Map<string, number>();
  for (const l of labels) total.set(l, (total.get(l) ?? 0) + 1);
  let row = 0,
    x = 0,
    now: Sign | null = null;
  const sign = (label: string) => {
    now = label ? { label, count: total.get(label) ?? 0, row, x, width: 0 } : null;
    if (!now) return;
    signs.push(now);
    x += DIVIDER;
  };
  labels.forEach((label, index) => {
    const fresh = index === 0 || label !== labels[index - 1];
    if (fresh && now) x = Math.max(x, now.x + SIGN);
    const need = fresh && label ? Math.max(SIGN, DIVIDER + PITCH) : PITCH;
    // แถวหนึ่งมีอย่างน้อยหนึ่งกล่องเสมอ หน้าต่างแคบแค่ไหนก็ไม่วนไม่จบ
    if (x > 0 && x + need > width) {
      row++;
      x = 0;
      sign(label);
    } else if (fresh) sign(label);
    slots.push({ index, row, x: x + PITCH / 2 });
    x += PITCH;
    if (now) now.width = Math.max(x - now.x, Math.min(SIGN, width - now.x));
  });
  return { slots, signs, rows: labels.length ? row + 1 : 0 };
}

/** กล่องที่อยู่ตรงจุดนี้ของชั้น นับเซนติเมตรจากกล่องแรกกับผิวบนสุด · ไม่มีกล่องคืนลบหนึ่ง */
export function slotAt({ slots }: Layout, x: number, y: number): number {
  const row = Math.floor(y / SHELF.row);
  if (y < 0 || (row + 1) * SHELF.row - y > CASE.h) return -1;
  // กล่องเรียงตามแถวแล้วตามซ้ายไปขวา หาแบบแบ่งครึ่ง
  let lo = 0,
    hi = slots.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1,
      s = slots[mid]!;
    if (s.row < row || (s.row === row && s.x + PITCH / 2 <= x)) lo = mid + 1;
    else hi = mid;
  }
  const s = slots[lo];
  return s?.row === row && s.x - PITCH / 2 <= x ? lo : -1;
}
