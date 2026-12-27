/* หาว่ามีของทับภาพหนังไหม โดยไม่กวาดทุกจุดทุกครั้ง (BUGS ข้อ 1259)
   จอ 2560 กรอบหนังมีจุดให้ดูกว่าสี่ร้อยจุด เดิมกวาดครบทุก 80 ms กินราว 55 ms ต่อครั้ง ยุบขยายเมนูซ้ายจึงหน่วง */

type Point = [number, number];
/** จุดที่ดูต่อรอบ กรอบใหญ่สุดครบทุกจุดในราวหนึ่งวินาที */
const PER_LOOK = 32;

/** จุดในกรอบ ห่างกันไม่เกินราว 110 กับ 70 จุด อย่างน้อยเก้าจุด (BUGS ข้อ 175.34) */
export function gridOf(x: number, y: number, w: number, h: number): Point[] {
  const nx = Math.max(3, Math.ceil(w / 110) + 1),
    ny = Math.max(3, Math.ceil(h / 70) + 1);
  return Array.from({ length: nx * ny }, (_, i) => [
    x + 2 + ((w - 4) * (i % nx)) / (nx - 1),
    y + 2 + ((h - 4) * Math.floor(i / nx)) / (ny - 1),
  ]);
}

/** ตัวดูของทับที่จำผลรอบก่อน · all คือมีของใหม่ขึ้นมาในหน้า ดูครบทุกจุดทันที */
export function coverScan() {
  let covered = false,
    all = true,
    next = 0;
  return {
    /** มีของใหม่ขึ้นมาในหน้า รอบหน้าดูครบทุกจุด */
    refresh: () => {
      all = true;
    },
    look: (points: Point[], hit: (p: Point) => boolean) => {
      // กำลังโดนทับอยู่ ดูครบทุกรอบ ของที่ทับปิดแล้วภาพหนังกลับมาทันที
      if (all || covered) {
        covered = points.some(hit);
        all = false;
        return covered;
      }
      for (let i = 0; i < Math.min(PER_LOOK, points.length) && !covered; i++)
        covered = hit(points[next++ % points.length]!);
      next %= points.length;
      return covered;
    },
  };
}
export type CoverScan = ReturnType<typeof coverScan>;
