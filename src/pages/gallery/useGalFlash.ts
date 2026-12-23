/* เลื่อนไปหาภาพในคลังภาพแล้วกะพริบบอก (BUGS ข้อ 203.57) · แยกจาก GalleryPage.tsx
   ภาพอยู่ก้อนไกลจอยังไม่ถูกวาด หาจากลำดับก้อนกับระยะในก้อนแทนการหาช่องภาพ (BUGS ข้อ 1113) */
import { useEffect, useLayoutEffect, type RefObject } from "react";
import { holdRow, scrollerOf } from "../../lib/nearRows";

/** กะพริบกี่มิลลิวินาที เท่ากับ galflash สามรอบใน gallery.css */
const FLASH_MS = 2400;

/** goal ลำดับก้อนที่มีภาพนั้น ไม่มีคือ -1 · inside แถวของภาพอยู่ใต้ขอบบนของก้อนกี่จุด · onDone หยุดกะพริบ */
export function useGalFlash(
  root: RefObject<HTMLElement | null>,
  chunks: (root: HTMLElement) => ArrayLike<HTMLElement>,
  goal: number,
  inside: number,
  onDone: () => void,
) {
  useLayoutEffect(() => {
    const el = goal >= 0 && root.current && chunks(root.current)[goal],
      box = el && scrollerOf(el);
    // แถวของภาพอยู่ราวหนึ่งในสามจากบน เห็นแถวข้างเคียงทั้งสองด้าน
    if (el && box) return holdRow(box, el, box.clientHeight / 3 - inside);
  }, [goal, inside, root, chunks]);
  useEffect(() => {
    if (goal < 0) return;
    const t = window.setTimeout(onDone, FLASH_MS);
    return () => window.clearTimeout(t);
  }, [goal, onDone]);
}
