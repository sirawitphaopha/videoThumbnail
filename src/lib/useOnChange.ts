/* ล้างหรือตั้งค่าใหม่ทันทีที่ค่าที่ดูอยู่เปลี่ยน ก่อนหน้าจะวาด (BUGS ข้อ 1194)
   เดิมล้างใน useEffect ซึ่งทำงานหลังวาดแล้ว จอขึ้นค่าเก่าหนึ่งรอบแล้วค่อยเปลี่ยน และวาดซ้ำโดยไม่จำเป็น */
import { useState } from "react";

/** ครั้งแรกกับทุกครั้งที่ค่าใน watch เปลี่ยน เรียก reset
    · reset ทำได้แค่ตั้งค่า useState ของชิ้นเดียวกัน ห้ามขอข้อมูลหรือแตะของนอกหน้า งานแบบนั้นอยู่ใน useEffect
    · ค่าใน watch ต้องเป็นตัวเดิมเมื่อไม่ได้เปลี่ยน (ตัวหนังสือ ตัวเลข หรือค่าจาก useMemo useState) ห้ามสร้างก้อนใหม่ทุกครั้งที่วาด หน้าจะวนไม่จบ */
export function useOnChange(watch: readonly unknown[], reset: () => void) {
  const [seen, setSeen] = useState<readonly unknown[] | null>(null);
  if (seen && seen.length === watch.length && seen.every((x, i) => Object.is(x, watch[i]))) return;
  setSeen(watch);
  reset();
}
