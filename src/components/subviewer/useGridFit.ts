/* จำนวนภาพต่อหน้ากับความสูงกรอบภาพ วัดจากกรอบจริงให้เต็มพอดี (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import { useLayoutEffect, useRef, useState } from "react";
import { SIMG_COLS, SIMG_GAP, SIMG_H, lastFit } from "./simgKeep";

/** off ดูภาพเต็มอยู่ ตารางไม่อยู่บนจอ ไม่วัด */
export function useGridFit(off: boolean) {
  const fit = useRef<HTMLDivElement>(null);
  // ภาพต่อหน้าเท่าที่วางได้เต็มความสูงกรอบ ไม่เหลือที่ว่างข้างล่าง (BUGS ข้อ 141 พี่กันทัก 15 พ.ย. 2569 "เว้นที่ไว้ข้างล่างทำไมเยอะเเยะ")
  // เริ่มจากค่าที่วัดได้ล่าสุด ไม่ใช่ 40 ทุกครั้ง (ข้อ 346.1 ②)
  const [per, setPer] = useState(lastFit.per);
  const [picH, setPicH] = useState(lastFit.picH);
  useLayoutEffect(() => {
    const el = fit.current;
    if (!el || off) return;
    const ro = new ResizeObserver(() => {
      // กรอบที่ยังไม่มีขนาด (หน้าถูกซ่อน) ไม่วัด ไม่งั้นได้ 1 แถวแล้วจำค่าผิดไว้ใช้รอบหน้า
      if (el.clientHeight <= 0) return;
      const rows = Math.max(1, Math.floor((el.clientHeight + SIMG_GAP) / (SIMG_H + SIMG_GAP)));
      lastFit.per = Math.min(48, rows * SIMG_COLS);
      // ที่เหลือใต้แถวสุดท้ายแบ่งให้กรอบภาพทุกแถวสูงขึ้น ตารางเต็มกรอบพอดี
      lastFit.picH = Math.max(74, Math.floor((el.clientHeight - (rows - 1) * SIMG_GAP) / rows) - (SIMG_H - 74) - 2);
      setPer(lastFit.per);
      setPicH(lastFit.picH);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [off]);
  return { fit, per, picH };
}
