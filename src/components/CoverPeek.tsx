/* ปกเต็มลอยข้างของที่ชี้ ใช้ในรายการหนังของแผงนักแสดงและรายการเปิดล่าสุดทุกหน้า (BUGS ข้อ 925) (BUGS ข้อ 584.83 พี่กัน "ชี้เเล้วรูปปกตัวเต็มเเสดงด้วย")
   วัดที่ว่างบนจอก่อนวาง ฝั่งซ้ายของแถวก่อนเพราะแผงอยู่ขวาสุด ไม่พอค่อยวางขวา ไม่ล้นขอบบนล่าง (สกิล popup-fit) */
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function CoverPeek(p: {
  src: string;
  anchor: DOMRect;
  /** วางขวาก่อน ใช้กับรายการเต็มหน้า */ right?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const place = () => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth,
      h = el.offsetHeight,
      gap = 10,
      vw = window.innerWidth,
      vh = window.innerHeight;
    const a = p.anchor;
    const toLeft = a.left - w - gap,
      toRight = a.right + gap;
    let left = p.right ? (toRight + w <= vw - 8 ? toRight : toLeft) : toLeft;
    if (left < 8) left = Math.min(toRight, vw - w - 8);
    const top = Math.max(8, Math.min(a.top + a.height / 2 - h / 2, vh - h - 8));
    setPos({ left, top });
  };
  useLayoutEffect(place, [p.anchor, p.src, p.right]);
  return createPortal(
    <div
      ref={box}
      className="jcover-peek"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
      data-jav-cover-peek
    >
      <img src={p.src} alt="" draggable={false} onLoad={place} />
    </div>,
    document.body,
  );
}
