/* ชี้กับลากแถบเลื่อน · แยกจาก OverlayScrollbar.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import type { Bars } from "./ovBars";
import { byHand, stickyBands, type Thumb } from "./ovCalc";

/** คืนตัวเลิกฟัง */
export function grabBars({ vt, ht, show }: Bars) {
  const hoverOn = (t: Thumb) => () => {
    t._hov = true;
    t.style.transition = "opacity .6s ease";
    t.style.opacity = "1";
    t.style.pointerEvents = "auto";
  };
  const hoverOff = (t: Thumb) => () => {
    t._hov = false;
    show(t);
  };
  const onVEnter = hoverOn(vt),
    onVLeave = hoverOff(vt),
    onHEnter = hoverOn(ht),
    onHLeave = hoverOff(ht);
  vt.addEventListener("mouseenter", onVEnter);
  vt.addEventListener("mouseleave", onVLeave);
  ht.addEventListener("mouseenter", onHEnter);
  ht.addEventListener("mouseleave", onHLeave);

  const drag = (t: Thumb, axis: "y" | "x") => (e: MouseEvent) => {
    e.preventDefault();
    const el = t._el;
    if (!el) return;
    t._drag = true;
    byHand();
    const start = axis === "y" ? e.clientY : e.clientX;
    const startPos = axis === "y" ? el.scrollTop : el.scrollLeft;
    const len = axis === "y" ? t.offsetHeight : t.offsetWidth;
    const run = axis === "y" ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
    const sb = axis === "y" ? stickyBands(el) : { top: 0, bottom: 0 };
    const track = (axis === "y" ? el.clientHeight - sb.top - sb.bottom : el.clientWidth) - len;
    const move = (ev: MouseEvent) => {
      if (track <= 0) return;
      const d = ((axis === "y" ? ev.clientY : ev.clientX) - start) / track;
      if (axis === "y") el.scrollTop = startPos + d * run;
      else el.scrollLeft = startPos + d * run;
    };
    const up = () => {
      t._drag = false;
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      show(t);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  };
  const dragV = drag(vt, "y"),
    dragH = drag(ht, "x");
  vt.addEventListener("mousedown", dragV);
  ht.addEventListener("mousedown", dragH);

  return () => {
    vt.removeEventListener("mouseenter", onVEnter);
    vt.removeEventListener("mouseleave", onVLeave);
    ht.removeEventListener("mouseenter", onHEnter);
    ht.removeEventListener("mouseleave", onHLeave);
    vt.removeEventListener("mousedown", dragV);
    ht.removeEventListener("mousedown", dragH);
  };
}
