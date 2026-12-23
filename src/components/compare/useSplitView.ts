/* ซูม เลื่อน และลากเส้นแบ่งของช่องเทียบภาพ · แยกจาก ImageCompare.tsx ให้หน้าต่างปรับภาพของหน้า encode ใช้ร่วม (BUGS ข้อ 1074)
   ล้อเมาส์ซูมยึดจุดที่ชี้ ลากเลื่อนภาพ ลากใกล้เส้นแบ่งไม่เกิน 14 จุดคือลากเส้น ดับเบิลคลิกกลับพอดีจอ */
import { useRef, useState } from "react";

/** k ขยายกี่เท่าของขนาดพอดีช่อง · x y เลื่อนจากกลางช่องกี่จุดของจอ */
export type SplitZoom = { k: number; x: number; y: number };
export const FIT: SplitZoom = { k: 1, x: 0, y: 0 };

export function useSplitView() {
  const [split, setSplit] = useState(0.5);
  const [view, setView] = useState(FIT);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; what: "pan" | "split" } | null>(null);
  const zoomAt = (e: React.WheelEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const cx = e.clientX - r.left - r.width / 2,
      cy = e.clientY - r.top - r.height / 2;
    setView((v) => {
      const k = Math.max(1, Math.min(16, v.k * (e.deltaY < 0 ? 1.25 : 0.8)));
      const f = k / v.k;
      return k === 1 ? FIT : { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  };
  /** split คือช่องที่สองภาพซ้อนกันและมีเส้นแบ่ง */
  const paneEvents = (what: "pan" | "split") => ({
    onWheel: (e: React.WheelEvent<HTMLDivElement>) => zoomAt(e, e.currentTarget),
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      const r = e.currentTarget.getBoundingClientRect();
      const nearSplit = what === "split" && Math.abs(e.clientX - (r.left + r.width * split)) < 14;
      drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, what: nearSplit ? "split" : "pan" };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d) return;
      if (d.what === "split") {
        const r = e.currentTarget.getBoundingClientRect();
        setSplit(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
      } else setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
    },
    onPointerUp: () => {
      drag.current = null;
    },
    onDoubleClick: () => setView(FIT),
  });
  return { split, view, setView, paneEvents };
}
