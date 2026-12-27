/* รายการการ์ดปกในหน้าตรวจทานปก วาดของในการ์ดเฉพาะใบที่เห็นกับใบใกล้จอ (BUGS ข้อ 1278)
   เดิมคลังเก้าร้อยเรื่องสร้างครบทุกใบ แปดหมื่นกว่าชิ้นค้างอยู่ในหน้าตั้งค่าตลอด เลื่อนหน้าไหนของหน้าตั้งค่าก็หน่วงตาม
   ใบไกลจอเป็นกล่องเปล่าสูงเท่าใบจริงที่วัดได้ แถบเลื่อนจึงยาวเท่าเดิม */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { CoverRec } from "../../lib/api";
import { nearHeight, useNearRows } from "../../lib/nearRows";
import { useOrderedCards } from "../../lib/orderedCards";

/** น้อยกว่านี้วาดครบทุกใบ */
const DRAW_ALL = 40;

export default function CoverGrid({ list, draw }: { list: CoverRec[]; draw: (r: CoverRec) => ReactNode }) {
  const grid = useRef<HTMLDivElement>(null);
  const near = useNearRows(grid, list.length, 8, (g) => g.children),
    [from, to] = list.length > DRAW_ALL ? near : [0, list.length];
  useLayoutEffect(() => nearHeight(grid.current, grid.current?.children), [from, list.length]);
  useOrderedCards(grid, list.length > 0);
  return (
    <div className="jcov-grid" ref={grid}>
      {list.map((r, i) => (i >= from && i < to ? draw(r) : <div key={r.code} data-far="" />))}
    </div>
  );
}
