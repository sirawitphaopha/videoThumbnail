/* กดปุ่มหมวดแล้วเลื่อนไปหมวดนั้น และบอกว่ากำลังดูหมวดไหนอยู่ (BUGS ข้อ 719)
   หมวดท้ายสั้นกว่าจอ เลื่อนสุดแล้วยังไม่ถึงขอบบน จึงถือหมวดที่กดไว้จนกว่าคนจะเลื่อนเอง */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { glideBox } from "../../lib/glide";
import { nearMoved } from "../../lib/nearRows";

const scroller = (el: HTMLElement) => el.closest<HTMLElement>("[data-settingsscroll]");
/** ความสูงของหัวทุกชั้นที่ตรึงอยู่บนจอ หัวหัวข้อ แถบเครื่องมือ หัวตาราง */
const stuck = (el: HTMLElement) =>
  [":scope > h3", "[data-tag-bar]", "thead"].reduce(
    (n, s) => n + (el.querySelector<HTMLElement>(s)?.offsetHeight ?? 0),
    0,
  );

export function useTagSpy(root: RefObject<HTMLDivElement | null>, active: boolean, dep: unknown) {
  const [at, setAt] = useState("");
  const pin = useRef("");
  useEffect(() => {
    const el = root.current,
      sc = el && scroller(el);
    if (!active || !el || !sc) return; // ซ่อนอยู่ ไม่ต้องตามการเลื่อนของหน้าอื่น
    let raf = 0;
    const look = () => {
      raf = 0;
      if (pin.current) {
        setAt(pin.current);
        return;
      }
      const line = sc.getBoundingClientRect().top + stuck(el) + 8;
      let cur = "";
      for (const e of el.querySelectorAll<HTMLElement>("[data-tag-anchor]")) {
        if (e.getBoundingClientRect().top > line) break;
        cur = e.dataset.tagAnchor!;
      }
      setAt(cur);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(look);
    };
    const free = () => {
      pin.current = "";
    };
    look();
    sc.addEventListener("scroll", on, { passive: true });
    sc.addEventListener("wheel", free, { passive: true });
    window.addEventListener("keydown", free);
    return () => {
      cancelAnimationFrame(raf);
      sc.removeEventListener("scroll", on);
      sc.removeEventListener("wheel", free);
      window.removeEventListener("keydown", free);
    };
  }, [root, active, dep]);

  const go = useCallback(
    (id: string) => {
      const el = root.current,
        sc = el && scroller(el),
        to = el?.querySelector<HTMLElement>(`[data-tag-anchor="${CSS.escape(id)}"]`);
      if (!el || !sc || !to) return;
      pin.current = id;
      setAt(id);
      const off = () => to.getBoundingClientRect().top - sc.getBoundingClientRect().top - stuck(el);
      // แถวไกลสูงโดยประมาณ ระหว่างเลื่อนแถวจริงเข้ามาแทน หมวดขยับได้หลายสิบจุด ถึงแล้วปรับให้ตรงอีกไม่กี่เฟรม
      const settle = (n: number) => {
        if (pin.current !== id || !to.isConnected) return;
        const d = off();
        if (Math.abs(d) > 1) {
          sc.scrollTop += d;
          nearMoved(sc);
        }
        if (n > 0) requestAnimationFrame(() => settle(n - 1));
      };
      glideBox(sc, sc.scrollTop + off(), () => settle(6));
    },
    [root],
  );
  return { at, go };
}
