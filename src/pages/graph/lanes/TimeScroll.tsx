/* แถบเลื่อนซ้ายขวาใต้กราฟ (แยกจาก zoom.tsx BUGS ข้อ 1194) */
import { useRef } from "react";

/** แถบเลื่อนซ้ายขวา แบบ Audacity · ก้อนกว้างตามช่วงที่ซูม ลากเพื่อเลื่อน กดที่แถบเพื่อกระโดด · ลูกศรซ้ายขวาเลื่อนทีละหนึ่งในสิบ */
export function TimeScroll({
  dur,
  t0,
  t1,
  left,
  right,
  onPan,
  onBusy,
}: {
  dur: number;
  t0: number;
  t1: number;
  left: number;
  right: number;
  onPan: (center: number) => void;
  onBusy?: (on: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; c: number } | null>(null);
  // ลากแล้วขยับกราฟไม่เกินหนึ่งครั้งต่อเฟรมจอ เมาส์ส่งตำแหน่งถี่กว่าเฟรม วาดกราฟใหม่ทุกครั้งแล้วกระตุก (พี่กันทัก 11 พ.ย. 2569 "เเถบเลื่อนนี้โคตรเลล็ก เเละกระตุก")
  const pend = useRef<{ c: number; raf: number } | null>(null);
  const panSoon = (c: number) => {
    if (pend.current) {
      pend.current.c = c;
      return;
    }
    pend.current = {
      c,
      raf: requestAnimationFrame(() => {
        const p = pend.current;
        pend.current = null;
        if (p) onPan(p.c);
      }),
    };
  };
  const panNow = () => {
    const p = pend.current;
    if (!p) return;
    cancelAnimationFrame(p.raf);
    pend.current = null;
    onPan(p.c);
  };
  const all = !dur || t1 - t0 >= dur * 0.999,
    span = t1 - t0,
    mid = (t0 + t1) / 2;
  const toTime = (dx: number) => (dx / Math.max(1, ref.current?.clientWidth ?? 1)) * dur;
  return (
    <div
      className="tscroll"
      ref={ref}
      style={{ marginLeft: left, marginRight: right }}
      data-tscroll
      onPointerDown={(e) => {
        if (all || (e.target as HTMLElement).dataset.thumb) return;
        const r = e.currentTarget.getBoundingClientRect();
        onPan(((e.clientX - r.left) / r.width) * dur);
      }}
    >
      <div
        className={"thumb" + (all ? " all" : "")}
        data-thumb="1"
        style={{ left: (dur ? (t0 / dur) * 100 : 0) + "%", width: Math.max(dur ? (span / dur) * 100 : 100, 2) + "%" }}
        role="scrollbar"
        aria-orientation="horizontal"
        aria-label="เลื่อนช่วงที่ดู"
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(t0)}
        tabIndex={all ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            onPan(mid - span / 10);
          }
          if (e.key === "ArrowRight") {
            e.preventDefault();
            onPan(mid + span / 10);
          }
        }}
        onPointerDown={(e) => {
          if (all) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, c: mid };
          onBusy?.(true);
        }}
        onPointerMove={(e) => {
          if (drag.current) panSoon(drag.current.c + toTime(e.clientX - drag.current.x));
        }}
        onPointerUp={() => {
          panNow();
          if (drag.current) onBusy?.(false);
          drag.current = null;
        }}
        onPointerCancel={() => {
          panNow();
          if (drag.current) onBusy?.(false);
          drag.current = null;
        }}
      />
    </div>
  );
}
