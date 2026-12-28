/* เรื่องที่กดเลือกอยู่ระดับเดิมบนจอตอนชั้นวางเรียงใหม่ (BUGS ข้อ 178.24 พี่กันสั่ง "เราสามารถให้มันคงที่ได้มั้ย")
   แผงรายละเอียดเปิดแล้วชั้นวางแคบลง แถวละกี่เรื่องลดลง (เช่น 7 เหลือ 5) เรื่องที่กดถูกเรียงไปแถวต่ำลง ปิดแผงแล้วกลับขึ้น
   จำระดับของการ์ดที่กดตั้งแต่กดเมาส์ (ก่อนแผงเปิด) แล้วหลังเรียงใหม่เลื่อนกล่องชั้นวางชดเชย ให้การ์ดนั้นอยู่ระดับเดิม
   ผู้ใช้เลื่อนเองแล้วจำระดับใหม่ · ช่วงที่ชั้นวางกำลังเรียงใหม่ไม่จำ (การเลื่อนที่เบราว์เซอร์ดันเองตอนความสูงเปลี่ยน)
   มุมมองตารางไม่มีการ์ด data-mid จึงไม่ทำอะไร */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { quietNow, scrollQuiet } from "../../components/ovbar/ovCalc";
import { nearMoved } from "../../lib/nearRows";

export function useKeepSel(wrapRef: RefObject<HTMLDivElement | null>, sel: string | null) {
  const anchor = useRef<{ id: string; top: number } | null>(null);
  const busyUntil = useRef(0);
  const card = (id: string) => wrapRef.current?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`) ?? null;
  const topOf = (el: HTMLElement) => el.getBoundingClientRect().top - wrapRef.current!.getBoundingClientRect().top;
  const remember = (id: string) => {
    const el = card(id);
    if (el) anchor.current = { id, top: topOf(el) };
  };
  const fix = (inEffect: boolean) => {
    const a = anchor.current,
      w = wrapRef.current;
    if (!a || !w) return;
    const el = card(a.id);
    if (!el) return;
    const d = topOf(el) - a.top;
    if (Math.abs(d) > 1) {
      scrollQuiet(w, w.scrollTop + d);
      nearMoved(w, inEffect);
    }
  };
  // เรียงใหม่หลายจังหวะ (แผงขึ้น ความกว้างเปลี่ยน แถวละกี่เรื่องคิดใหม่) จึงตามแก้หลายเฟรมแล้วค่อยกลับไปจำตามการเลื่อน
  const follow = (inEffect: boolean) => {
    busyUntil.current = performance.now() + 400;
    if (wrapRef.current) quietNow(wrapRef.current); // บางครั้งเบราว์เซอร์ขยับให้พอดีเองก่อน โปรแกรมไม่ได้เลื่อนสักครั้ง
    let n = 0;
    const tick = () => {
      fix(inEffect && !n);
      if (++n < 8) requestAnimationFrame(tick);
    };
    tick();
  };
  useEffect(() => {
    const w = wrapRef.current;
    if (!w) return;
    // จำตั้งแต่กดเมาส์ ก่อนเรื่องถูกเลือกและแผงเปิด
    const down = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-mid]");
      if (el?.dataset.mid) anchor.current = { id: el.dataset.mid, top: topOf(el) };
    };
    const scroll = () => {
      if (performance.now() > busyUntil.current && anchor.current) remember(anchor.current.id);
    };
    const ro = new ResizeObserver(() => follow(false));
    ro.observe(w);
    w.addEventListener("pointerdown", down, true);
    w.addEventListener("scroll", scroll, { passive: true });
    return () => {
      ro.disconnect();
      w.removeEventListener("pointerdown", down, true);
      w.removeEventListener("scroll", scroll);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // เลือกจากแป้นพิมพ์หรือที่อื่นที่ไม่ได้กดเมาส์ จำระดับตอนนี้ไว้ก่อน
  useLayoutEffect(() => {
    if (sel && anchor.current?.id !== sel) remember(sel);
    follow(true);
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** เลือกเรื่องไว้ สลับภาพปกกับตารางแล้วเลื่อนให้เรื่องนั้นอยู่กลางจอ ไม่ได้เลือกกลับบนสุด · ย้ายมาจาก ShelfPage.tsx ทั้งก้อน (BUGS ข้อ 471.6) */
export function useCenterOnView(wrapRef: RefObject<HTMLDivElement | null>, sel: string | null, view: string) {
  // เลือกเรื่องไว้ สลับแล้วเลื่อนให้เรื่องนั้นอยู่กลางจอ (BUGS ข้อ 359.9 ลองแล้ว เลือกเรื่องที่เลื่อนไว้ 1,447 จุด สลับแล้วกลับบนสุด เรื่องที่เลือกหลุดจอทั้งไปและกลับ)
  useEffect(() => {
    const w = wrapRef.current;
    if (!w) return;
    w.scrollTo({ top: 0 });
    if (!sel) return;
    // ชั้นแบบภาพปกวัดความกว้างแล้วจัดแถวใหม่หลังวาดครั้งแรก ตำแหน่งของเรื่องขยับอีกหลายเฟรม จึงเลื่อนตามจนครบ 8 เฟรม (ลองแล้ว เลื่อนครั้งเดียวไปจบล่างสุด เรื่องที่เลือกไม่อยู่บนจอ)
    let n = 0,
      raf = 0;
    const center = () => {
      const el = w.querySelector<HTMLElement>(`[data-mid="${CSS.escape(sel)}"]`);
      if (el) {
        const wr = w.getBoundingClientRect(),
          r = el.getBoundingClientRect();
        scrollQuiet(w, Math.max(0, w.scrollTop + r.top - wr.top - (w.clientHeight - r.height) / 2));
        nearMoved(w, !n);
      }
      if (++n < 8) raf = requestAnimationFrame(center);
    };
    center();
    return () => cancelAnimationFrame(raf);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
}
