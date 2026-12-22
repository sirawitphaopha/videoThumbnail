import { useEffect } from "react";

/**
 * แถบเลื่อนลอยที่วาดเอง ใช้ทั้งโปรแกรม (สกิล web-craft 6.23)
 * ยกจาก warfarin-dash components/ui/OverlayScrollbar.tsx ทั้งชุด รวมจุดที่แก้แล้วทุกจุด
 * แถบเลื่อนของระบบซ่อนไว้ใน styles/app.css · ตัวนี้ตัวเดียวคุมทุกกล่องที่เลื่อนได้ หน้าใหม่ไม่ต้องทำอะไรเพิ่ม
 * จังหวะ เลื่อนแล้วโผล่ 0.6 วินาที · หยุด 0.4 วินาทีแล้วเริ่มจาง · จางหมดใน 1.3 วินาที · ชี้หรือลากอยู่ ค้างไว้
 * 🔴 แถบแนวนอนไม่จางเอง เพราะล้อเมาส์เลื่อนแนวนอนไม่ได้ ต้องลากแถบอย่างเดียว
 * 🔴 กล่องพ้นจอหรือลอดใต้แถบชื่อ ต้องซ่อน ห้ามบีบตำแหน่งกลับเข้ามา
 * 🔴 ระหว่างจาง ยังเอาเมาส์ไปโดนได้ ตัดการรับเมาส์หลังจางหมดจริงเท่านั้น
 */
import { makeBars, type Bars } from "./ovbar/ovBars";
import { NEAR, allowBox, byHand, scrollableH, scrollableV, seenRight, wasQuiet } from "./ovbar/ovCalc";
import { grabBars } from "./ovbar/ovGrab";

/** เลื่อนแล้วโผล่ เมาส์เข้าใกล้ขอบแล้วโผล่ */
function watchers({ vt, ht, hideNow, posV, posH, show, follow }: Bars) {
  const onScroll = (e: Event) => {
    const box = e.target as HTMLElement | null;
    if (!box || !(box instanceof HTMLElement) || box.hasAttribute("data-no-ovbar") || !allowBox(box)) return;
    // โปรแกรมเลื่อนให้เอง แถบที่เห็นอยู่ขยับตาม แถบที่ซ่อนไม่โผล่
    if (wasQuiet(box)) {
      follow();
      return;
    }
    if (box.scrollHeight > box.clientHeight + 1 && posV(box)) show(vt);
    if (box.scrollWidth > box.clientWidth + 1 && posH(box)) show(ht);
    if (ht._el && ht._el !== box && !ht._drag) {
      if (ht._el.isConnected) posH(ht._el);
      else hideNow(ht);
    }
    if (vt._el && vt._el !== box && !vt._drag) {
      if (vt._el.isConnected) posV(vt._el);
      else hideNow(vt);
    }
  };

  const onMove = (e: MouseEvent) => {
    if (vt._drag || ht._drag) return;
    const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    if (!under || under === vt || under === ht) return;
    const ev = scrollableV(under);
    if (ev && allowBox(ev)) {
      const r = ev.getBoundingClientRect();
      const right = seenRight(ev);
      if (e.clientX >= right - NEAR && e.clientX <= right + 4 && e.clientY >= r.top && e.clientY <= r.bottom) {
        if (posV(ev)) show(vt);
      }
    }
    const eh = scrollableH(under);
    if (eh && allowBox(eh)) {
      const r = eh.getBoundingClientRect();
      if (e.clientY >= r.bottom - NEAR && e.clientY <= r.bottom + 4 && e.clientX >= r.left && e.clientX <= r.right) {
        if (posH(eh)) show(ht);
      }
    }
  };

  return { onScroll, onMove };
}

export default function OverlayScrollbar() {
  useEffect(() => {
    const bars = makeBars(),
      { vt, ht, hideNow, follow } = bars,
      { onScroll, onMove } = watchers(bars),
      letGo = grabBars(bars);

    const gone = new MutationObserver(() => {
      for (const t of [vt, ht]) if (t._el && !t._el.isConnected) hideNow(t);
      follow();
    });
    gone.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", follow);
    const bodyRo = new ResizeObserver(follow);
    bodyRo.observe(document.body);
    const navEl = document.querySelector("[data-navbar]");
    const navRo = navEl ? new ResizeObserver(follow) : null;
    if (navEl && navRo) navRo.observe(navEl);

    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("wheel", byHand, { capture: true, passive: true });
    window.addEventListener("keydown", byHand, true);
    document.addEventListener("mousemove", onMove);

    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("wheel", byHand, true);
      window.removeEventListener("keydown", byHand, true);
      document.removeEventListener("mousemove", onMove);
      window.removeEventListener("resize", follow);
      bodyRo.disconnect();
      navRo?.disconnect();
      gone.disconnect();
      letGo();
      bars.drop();
    };
  }, []);

  return null;
}
