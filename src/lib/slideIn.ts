/* แผงด้านขวาเลื่อนเข้ามาจากขอบตอนเปิด และเลื่อนกลับออกไปตอนปิด (BUGS ข้อ 870 870.1)
   แผงเปิดอยู่แล้วกดเรื่องอื่น แผงอยู่กับที่ เปลี่ยนแค่เนื้อ
   ไม่ใช้ @keyframes เพราะสลับเมนูกลับมาหน้าเดิมแล้วมันเล่นซ้ำทุกครั้ง */
import { useLayoutEffect, useRef } from "react";

const IN = { duration: 280, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)" };
const OUT = { duration: 220, easing: "cubic-bezier(0.4, 0, 0.8, 0.4)" };

/** แผงที่เพิ่งถูกถอดในรอบวาดนี้ · แผงใหม่มาแทนทันทีแปลว่าสลับเรื่อง ไม่มีใครมาแทนแปลว่าปิด */
let leaving: object | null = null;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const away = (width: number) => ({ translate: `${width}px`, opacity: 0.4 });
const home = { translate: "0", opacity: 1 };

/** React ถอดแผงออกจากหน้าแล้ว เอาแผงเดิมมาลอยที่เดิมให้เลื่อนออก จบแล้วทิ้ง ชั้นวางข้างหลังขยายเต็มไปก่อน */
function slideOut(el: HTMLElement, at: DOMRect, scroll: number) {
  el.inert = true;
  Object.assign(el.style, {
    position: "fixed",
    boxSizing: "border-box",
    left: `${at.left}px`,
    top: `${at.top}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
    zIndex: "var(--z-float)",
  });
  document.body.append(el);
  el.scrollTop = scroll;
  el.animate([home, away(at.width)], { ...OUT, fill: "forwards" }).onfinish = () => el.remove();
}

/** ติด ref ที่ได้กับกล่องนอกสุดของแผง */
export function useSlideIn<T extends HTMLElement>() {
  const box = useRef<T>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const swapped = leaving !== null;
    leaving = null;
    if (!swapped && !calm()) el.animate([away(el.offsetWidth), home], IN);
    return () => {
      const at = el.getBoundingClientRect(),
        scroll = el.scrollTop,
        me = {};
      leaving = me;
      queueMicrotask(() => {
        if (leaving !== me) return;
        leaving = null;
        // กว้างศูนย์คือหน้านั้นซ่อนอยู่ ไม่มีอะไรให้เลื่อน
        if (!el.isConnected && at.width && !calm()) slideOut(el, at, scroll);
      });
    };
  }, []);
  return box;
}
