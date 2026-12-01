/* เรื่องที่กดเลือกอยู่ระดับเดิมบนจอตอนชั้นวางเรียงใหม่ (BUGS ข้อ 178.24 พี่กันสั่ง "เราสามารถให้มันคงที่ได้มั้ย")
   แผงรายละเอียดเปิดแล้วชั้นวางแคบลง แถวละกี่เรื่องลดลง (เช่น 7 เหลือ 5) เรื่องที่กดถูกเรียงไปแถวต่ำลง ปิดแผงแล้วกลับขึ้น
   จำระดับของการ์ดที่กดตั้งแต่กดเมาส์ (ก่อนแผงเปิด) แล้วหลังเรียงใหม่เลื่อนกล่องชั้นวางชดเชย ให้การ์ดนั้นอยู่ระดับเดิม
   ผู้ใช้เลื่อนเองแล้วจำระดับใหม่ · ช่วงที่ชั้นวางกำลังเรียงใหม่ไม่จำ (การเลื่อนที่เบราว์เซอร์ดันเองตอนความสูงเปลี่ยน)
   มุมมองตารางไม่มีการ์ด data-mid จึงไม่ทำอะไร */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

export function useKeepSel(wrapRef: RefObject<HTMLDivElement | null>, sel: string | null) {
  const anchor = useRef<{ id: string; top: number } | null>(null);
  const busyUntil = useRef(0);
  const card = (id: string) => wrapRef.current?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`) ?? null;
  const topOf = (el: HTMLElement) => el.getBoundingClientRect().top - wrapRef.current!.getBoundingClientRect().top;
  const remember = (id: string) => { const el = card(id); if (el) anchor.current = { id, top: topOf(el) }; };
  const fix = () => {
    const a = anchor.current, w = wrapRef.current;
    if (!a || !w) return;
    const el = card(a.id);
    if (!el) return;
    const d = topOf(el) - a.top;
    if (Math.abs(d) > 1) w.scrollTop += d;
  };
  // เรียงใหม่หลายจังหวะ (แผงขึ้น ความกว้างเปลี่ยน แถวละกี่เรื่องคิดใหม่) จึงตามแก้หลายเฟรมแล้วค่อยกลับไปจำตามการเลื่อน
  const follow = () => {
    busyUntil.current = performance.now() + 400;
    let n = 0;
    const tick = () => { fix(); if (++n < 8) requestAnimationFrame(tick); };
    tick();
  };
  useEffect(() => {
    const w = wrapRef.current;
    if (!w) return;
    // จำตั้งแต่กดเมาส์ ก่อนเรื่องถูกเลือกและแผงเปิด
    const down = (e: PointerEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-mid]"); if (el?.dataset.mid) anchor.current = { id: el.dataset.mid, top: topOf(el) }; };
    const scroll = () => { if (performance.now() > busyUntil.current && anchor.current) remember(anchor.current.id); };
    const ro = new ResizeObserver(() => follow());
    ro.observe(w);
    w.addEventListener("pointerdown", down, true);
    w.addEventListener("scroll", scroll, { passive: true });
    return () => { ro.disconnect(); w.removeEventListener("pointerdown", down, true); w.removeEventListener("scroll", scroll); };
  }, []);
  // เลือกจากแป้นพิมพ์หรือที่อื่นที่ไม่ได้กดเมาส์ จำระดับตอนนี้ไว้ก่อน
  useLayoutEffect(() => {
    if (sel && anchor.current?.id !== sel) remember(sel);
    follow();
  }, [sel]);
}
