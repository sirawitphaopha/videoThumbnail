/* ตัวเลขนับวิ่งจากค่าเดิมไปค่าใหม่ของการ์ดตัวเลขหน้าบรรทัดโค้ด (BUGS ข้อ 227 พี่กันสั่ง "ขออนิเมชั่น การ์ดนี้ ให้มันเด้ง เเละเลขขยับ")
   เปิดแท็บบรรทัดโค้ดทีไรวิ่งจาก 0 · เปลี่ยนตัวกรองระหว่างดูอยู่วิ่งจากค่าที่เห็น · 600 ms ช้าลงตอนท้าย
   หน้าตั้งค่าสร้างทุกแท็บไว้พร้อมกันแล้วซ่อน เดิมวิ่งจบตอนแท็บยังซ่อน พี่กันเลยไม่เห็นวิ่ง (BUGS ข้อ 227.1)
   หน้าบอกตรง ๆ ผ่าน on ว่าแท็บเปิดอยู่ไหม (ตัวเฝ้าการโผล่บนจอไม่แจ้งตอนแท็บถูกซ่อน ลองแล้วใช้ไม่ได้)
   เครื่องที่ตั้งลดการเคลื่อนไหวขึ้นค่าใหม่ทันที · ค่าจริงอยู่ที่ data-v ตัวตรวจอ่านได้โดยไม่ต้องรอวิ่งจบ */
import { useEffect, useRef, useState } from "react";

const MS = 600;

export default function CountUp({ v, show, on }: { v: number; show: (n: number) => string; on: boolean }) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  const [still] = useState(() => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  // แท็บซ่อนอยู่ ตั้งเป็น 0 ไว้ เปิดกลับมาจะเริ่มวิ่งจาก 0 ไม่แวบเห็นค่าสุดท้าย
  const [seen, setSeen] = useState(on);
  if (seen !== on) {
    setSeen(on);
    if (!on) setN(0);
  }
  useEffect(() => {
    if (!on || still) {
      from.current = on ? v : 0;
      return;
    }
    const a = from.current,
      t0 = performance.now();
    let id = 0;
    const step = (t: number) => {
      // เวลาของเฟรมแรกอาจเก่ากว่า t0 สัดส่วนจะติดลบจนเลขขึ้นค่าลบ ล็อกไม่ให้ต่ำกว่า 0 (BUGS ข้อ 227.3)
      const p = Math.max(0, Math.min(1, (t - t0) / MS)),
        e = 1 - (1 - p) ** 3;
      const cur = Math.round(a + (v - a) * e);
      from.current = cur;
      setN(cur);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [v, on, still]);
  return (
    <span className="lst-count" data-v={v}>
      {show(still && on ? v : n)}
    </span>
  );
}
