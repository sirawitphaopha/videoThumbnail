/* ตัวคิดของเส้นเวลา ช่วงห่างของเวลากำกับ (BUGS ข้อ 175.9) กับช่วงที่เส้นใกล้ช่วงที่เลือกแสดง (BUGS ข้อ 175.3 175.4) · ฟังก์ชันล้วน ไม่เกี่ยวหน้าจอ */

/** ช่วงห่างของเวลากำกับที่ใช้ได้ (มิลลิวินาที) จากถี่ไปห่าง */
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].map((s) => s * 1000);

/** ช่วงห่างของเวลากำกับที่ห่างกันบนจออย่างน้อย minPx จุด · span ความยาวที่เส้นแสดง · width ความกว้างเส้นเป็นจุด */
export function niceStep(span: number, width: number, minPx = 76): number {
  if (span <= 0 || width <= 0) return 0;
  for (const s of STEPS) if ((s / span) * width >= minPx) return s;
  return STEPS[STEPS.length - 1];
}

/** เวลาที่ขีดกำกับในช่วง v0 ถึง v1 ทุก step (ตรงพหุคูณของ step) */
export function marks(v0: number, v1: number, step: number): number[] {
  if (step <= 0) return [];
  const out: number[] = [];
  for (let t = Math.ceil(v0 / step) * step; t <= v1 + 0.5; t += step) out.push(t);
  return out;
}

export const WIN_MIN = 30_000;
export const WIN_MAX = 90_000;

/** ช่วงที่เส้นใกล้ช่วงที่เลือกแสดง ยาวหกเท่าของช่วง แต่ไม่ต่ำกว่า 30 วินาทีและไม่เกิน 90 วินาที ช่วงที่เลือกอยู่กลาง ชิดต้นหรือท้ายเรื่องแล้วไม่เลยขอบไฟล์
    a b เวลาเริ่มกับเวลาจบของช่วงที่เลือก · dur ความยาวทั้งเรื่อง (มิลลิวินาที) */
export function windowFor(a: number, b: number, dur: number): { from: number; to: number } {
  const span = Math.min(dur, Math.min(WIN_MAX, Math.max(WIN_MIN, (b - a) * 6)));
  const from = Math.max(0, Math.min(dur - span, (a + b) / 2 - span / 2));
  return { from, to: from + span };
}

/** ช่วงที่เลือกยังอยู่ในเส้นใกล้ช่วงที่เลือกห่างขอบพอไหม (เผื่อขอบละ 8% ของความยาวเส้น) · ไม่พอต้องเลื่อนเส้นตาม */
export function fitsWindow(a: number, b: number, w: { from: number; to: number }, dur: number): boolean {
  const m = (w.to - w.from) * 0.08;
  const lo = w.from <= 0 ? 0 : w.from + m,
    hi = w.to >= dur ? dur : w.to - m;
  return a >= lo && b <= hi;
}

/** ระยะห่างน้อยสุดของขีดจุดเปลี่ยนฉากบนเส้นเวลา (จุดบนจอ BUGS ข้อ 175.100) */
export const TICK_GAP = 4;

/** เลือกขีดที่ห่างจากขีดก่อนหน้าอย่างน้อย gap จุด รายการเรียงจากน้อยไปมาก · x(n) ตำแหน่งบนจอ */
export function spreadTicks(list: number[], x: (n: number) => number, gap: number): number[] {
  const out: number[] = [];
  let last = -Infinity;
  for (const n of list) {
    const px = x(n);
    if (px - last >= gap) {
      out.push(n);
      last = px;
    }
  }
  return out;
}
