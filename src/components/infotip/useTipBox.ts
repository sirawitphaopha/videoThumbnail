/* ที่วางกับการปิดของกล่อง ⓘ แยกจาก InfoTip.tsx (BUGS ข้อ 1133)
   วัดที่ว่างจริงทุกครั้งก่อนจอติด เปิดได้ทีละกล่อง Esc กับกดที่อื่นปิดเฉพาะกล่อง */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { visibleTop } from "../../lib/popupFit";

export type TipWidth = boolean | "fit";
export type TipLane = (btn: HTMLElement) => { left: number; right: number; top: number };
type Pos = { top: number; left: number; max: number; up: boolean };

let closeOpen: (() => void) | null = null;

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

export function useTipBox({ wide, lane }: { wide?: TipWidth; lane?: TipLane }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const gliding = useRef(false);
  const close = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  // ที่เดิมไม่วาดใหม่
  const put = (n: Pos) => setPos((p) => (p && p.top === n.top && p.left === n.left && p.max === n.max ? p : n));
  const place = (allowScroll: boolean) => {
    const b = btn.current?.getBoundingClientRect(),
      el = box.current;
    if (!b || !el) return;
    // กว้างจากปุ่มถึงขอบขวาหน้าต่าง ตั้งก่อนวัดความสูง เพราะกว้างขึ้นแล้วสูงลดลง
    const span = lane?.(btn.current!),
      x = span?.left ?? Math.max(b.left - 18, 8);
    if (wide) {
      const room = `${Math.max(380, (span ? Math.max(span.right, x + 480) : window.innerWidth - 8) - x)}px`;
      el.style.width = wide === "fit" ? "max-content" : room;
      if (wide === "fit") el.style.maxWidth = room;
    }
    const H = el.scrollHeight,
      W = el.offsetWidth;
    const top0 = visibleTop() + 8,
      bot0 = window.innerHeight - 8,
      gap = 6;
    if (span) {
      const top = Math.max(span.top, Math.min(b.bottom + gap, bot0 - H));
      put({ top, left: Math.min(x, window.innerWidth - W - 8), max: bot0 - top, up: false });
      return;
    }
    const below = bot0 - b.bottom - gap,
      above = b.top - gap - top0;
    let up = false,
      max = H;
    if (H <= below) up = false;
    else if (H <= above) up = true;
    else {
      const sc = scrollParent(btn.current),
        need = Math.ceil(H - below);
      if (allowScroll && sc && need <= sc.scrollHeight - sc.clientHeight - sc.scrollTop && b.top - need >= top0) {
        // ค่อย ๆ เลื่อน ห้ามวาร์บ · มีตัวกันเผื่อหน้าต่างอยู่หลังสุดแล้วเฟรมไม่เดิน ให้จบที่ปลายทางเสมอ
        gliding.current = true;
        setPos(null);
        const y0 = sc.scrollTop,
          t0 = performance.now(),
          D = 220;
        let fin = false;
        const end = () => {
          if (fin) return;
          fin = true;
          sc.scrollTop = y0 + need;
          gliding.current = false;
          place(false);
        };
        const step = (t: number) => {
          if (fin) return;
          const k = Math.min(1, (t - t0) / D);
          sc.scrollTop = y0 + need * (1 - Math.pow(1 - k, 3));
          if (k < 1) requestAnimationFrame(step);
          else end();
        };
        requestAnimationFrame(step);
        setTimeout(end, D + 120);
        return;
      }
      up = above > below;
      max = Math.max(160, up ? above : below);
    }
    const h = Math.min(H, max);
    const left = Math.min(x, window.innerWidth - W - 8);
    put({ top: up ? b.top - gap - h : b.bottom + gap, left, max, up });
  };

  // วัดหลังวาดแต่ก่อนจอติด
  useLayoutEffect(() => {
    if (open && !pos && !gliding.current) place(true);
  });

  useEffect(() => {
    if (!open) return;
    closeOpen = close;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    // เลื่อนจนปุ่ม ⓘ พ้นกรอบที่เห็น ปิดกล่อง ไม่ลอยตามไปทับหัวแผงหรือแถบชื่อ (AUDIT ข้อ 144 · สกิล web-craft 6.24 ⑤) · เลื่อนในกล่องเองไม่นับ
    const again = (e?: Event) => {
      if (gliding.current) return;
      if (e?.type === "scroll") {
        if (box.current && e.target instanceof Node && box.current.contains(e.target)) return;
        const b = btn.current?.getBoundingClientRect(),
          r = scrollParent(btn.current)?.getBoundingClientRect();
        if (b) {
          const top = Math.max(visibleTop(), r?.top ?? 0),
            bot = Math.min(window.innerHeight, r?.bottom ?? window.innerHeight);
          if (b.bottom <= top || b.top >= bot) {
            close();
            return;
          }
        }
      }
      place(false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown, true);
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    return () => {
      if (closeOpen === close) closeOpen = null;
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, true);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    closeOpen?.();
    setPos(null);
    setOpen(true);
  };
  return { open, pos, btn, box, close, toggle };
}
