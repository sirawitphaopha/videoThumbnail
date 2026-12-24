/* วางภาพของหน้าเทียบเฟรมลงช่อง ฟังก์ชันล้วน (แผน encode ชั้น 4.1)
   ทุกไฟล์วัดจากมุมของต้นฉบับซึ่งอยู่บนจุดเต็มของจอ สลับไฟล์แล้วจุดเดิมจึงไม่ขยับ · จุดของจอคือจุดจริง ไม่ใช่จุดของ CSS จอที่ขยาย 125% ต่างกัน */
import type { Box, Size } from "../encode/picture";

/** ระยะระหว่างช่องตอนวางข้างกัน */
const GAP = 6;

/** แบ่งห้องเป็น n ช่องเท่ากัน เลือกจำนวนคอลัมน์ที่ภาพใหญ่สุด · มุมช่องอยู่บนจุดเต็มของจอ */
export function gridOf(n: number, room: Size, picture: Size, dpr: number): Box[] {
  const whole = (v: number) => Math.floor(v * dpr) / dpr,
    gap = whole(GAP),
    cellOf = (cols: number) => {
      const rows = Math.ceil(n / cols),
        w = whole((room.w - gap * (cols - 1)) / cols),
        h = whole((room.h - gap * (rows - 1)) / rows);
      return { cols, w, h, scale: Math.min(w / picture.w, h / picture.h) };
    },
    best = Array.from({ length: n }, (_, i) => cellOf(i + 1)).reduce((a, b) => (b.scale > a.scale ? b : a));
  return Array.from({ length: n }, (_, i) => ({
    x: (i % best.cols) * (best.w + gap),
    y: Math.floor(i / best.cols) * (best.h + gap),
    w: best.w,
    h: best.h,
  }));
}

/** ภาพของไฟล์นี้เริ่มที่จุดไหนของต้นฉบับ · ตัดขอบดำออกแล้วเตี้ยกว่า วางกลางให้จุดเดียวกันตรงกัน
    เลขเต็มเสมอ เศษครึ่งจุดทำให้ภาพเบลอที่ 100% */
export const within = (picture: Size, world: Size) => ({
  x: Math.floor((world.w - picture.w) / 2),
  y: Math.floor((world.h - picture.h) / 2),
});

/** เลื่อนมุมภาพลงจุดเต็มของจอ ไม่งั้นที่ 100% ภาพคร่อมสองจุดแล้วเบลอ · corner มุมของช่องบนหน้าต่าง */
export function snapped(box: Box, corner: { x: number; y: number }, dpr: number): Box {
  const snap = (v: number, from: number) => Math.round((from + v) * dpr) / dpr - from;
  return { ...box, x: snap(box.x, corner.x), y: snap(box.y, corner.y) };
}
