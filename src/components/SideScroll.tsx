/* แถวเดียวเลื่อนซ้ายขวา ของเกินความกว้างแล้วมีปุ่มที่ขอบข้างที่ยังมีต่อ หมุนล้อเมาส์เลื่อนได้ (BUGS ข้อ 812)
   ของพอดีความกว้าง ไม่มีปุ่ม และล้อเมาส์เลื่อนหน้าตามปกติ */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IbBack, IbNext } from "./icons";

export default function SideScroll({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const left = el.scrollLeft > 1,
        right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    const wheel = (e: WheelEvent) => {
      const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : 0;
      const end = by > 0 ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 : el.scrollLeft <= 0;
      // สุดแถวแล้ว ปล่อยให้หน้าเลื่อนต่อ
      if (!by || end) return;
      e.preventDefault();
      el.scrollLeft += by;
    };
    read();
    const size = new ResizeObserver(read);
    size.observe(el);
    for (const x of el.children) size.observe(x);
    el.addEventListener("scroll", read, { passive: true });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      size.disconnect();
      el.removeEventListener("scroll", read);
      el.removeEventListener("wheel", wheel);
    };
  }, [children]);
  const go = (dir: 1 | -1) => box.current?.scrollBy({ left: dir * box.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className={"sidescroll" + (more.left || more.right ? " more" : "")} data-sidescroll>
      <div ref={box} className={className}>
        {children}
      </div>
      {more.left && (
        <button type="button" className="sidescroll-go left" title="เลื่อนไปทางซ้าย" onClick={() => go(-1)}>
          <IbBack size={16} />
        </button>
      )}
      {more.right && (
        <button type="button" className="sidescroll-go right" title="เลื่อนไปทางขวา ยังมีอีก" onClick={() => go(1)}>
          <IbNext size={16} />
        </button>
      )}
    </div>
  );
}
