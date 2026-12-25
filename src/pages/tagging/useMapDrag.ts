/* ลากคลุมช่องบนแผนที่ภาพได้ช่วง ตั้งแต่ต้นช่องแรกถึงท้ายช่องสุดท้าย (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.43)
   กดช่องเดียวแล้วปล่อยยังเป็นการไปดูตรงนั้น · ลากถึงขอบแผนที่แล้วเลื่อนให้เอง · Esc เลิก */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Cell, Span } from "../../lib/tagging/mapCalc";
import { spanCells } from "../../lib/tagging/mapBars";
import { useLatestRef } from "../../lib/useLatestRef";

type Held = { from: Cell; to: Cell; x: number; y: number; moved: boolean };
/** ใกล้ขอบบนหรือล่างเท่านี้จึงเลื่อน */
const EDGE = 26;

type DragIn = {
  box: RefObject<HTMLElement | null>;
  /** ช่องที่เริ่มเวลานี้ */
  cellOf: (from: number) => Cell | null;
  /** null คือแก้ไม่ได้ ลากแล้วไม่เกิดอะไร */
  onRange: ((s: Span) => void) | null;
};
export function useMapDrag({ box, cellOf, onRange }: DragIn) {
  const [live, setLive] = useState<Span | null>(null),
    [holding, setHolding] = useState(false),
    held = useRef<Held | null>(null),
    /** ปล่อยเมาส์แล้วเบราว์เซอร์ส่งการกดตามมา ไม่นับเป็นการกดช่อง */
    dragged = useRef(false);

  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-tg-cell]");
    return el && box.current?.contains(el) ? cellOf(Number(el.dataset.tgCell)) : null;
  };
  const follow = (h: Held) => {
    const c = cellAt(h.x, h.y);
    if (!c || (c.from === h.to.from && h.moved)) return;
    if (!h.moved && c.from === h.from.from) return;
    h.moved = true;
    h.to = c;
    setLive(spanCells(h.from, c));
  };
  const finish = (use: boolean) => {
    const h = held.current;
    if (!h) return;
    held.current = null;
    dragged.current = h.moved;
    setHolding(false);
    setLive(null);
    if (use && h.moved) onRange?.(spanCells(h.from, h.to));
  };

  const calls = useLatestRef({ follow, finish });
  useEffect(() => {
    if (!holding) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      calls.current.finish(false);
    };
    const leave = () => calls.current.finish(false);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", leave);
    let id = requestAnimationFrame(function step() {
      const h = held.current,
        el = box.current;
      if (h?.moved && el) {
        const r = el.getBoundingClientRect(),
          out = h.y < r.top + EDGE ? h.y - r.top - EDGE : Math.max(0, h.y - r.bottom + EDGE);
        if (out) {
          el.scrollBy(0, Math.max(-24, Math.min(24, out / 2)));
          calls.current.follow(h);
        }
      }
      id = requestAnimationFrame(step);
    });
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", leave);
      cancelAnimationFrame(id);
    };
  }, [holding, box, calls]);

  return {
    /** ช่วงระหว่างลาก */
    live,
    /** การกดนี้มาจากการลาก ถามแล้วล้าง */
    wasDrag: () => {
      const was = dragged.current;
      dragged.current = false;
      return was;
    },
    hold: {
      onPointerDown: (e: React.PointerEvent) => {
        dragged.current = false;
        if (e.button !== 0 || !onRange) return;
        const from = cellAt(e.clientX, e.clientY);
        if (!from) return;
        held.current = { from, to: from, x: e.clientX, y: e.clientY, moved: false };
        setHolding(true);
      },
      onPointerMove: (e: React.PointerEvent) => {
        const h = held.current;
        if (!h) return;
        if (!e.buttons) return finish(true);
        h.x = e.clientX;
        h.y = e.clientY;
        const was = h.moved;
        follow(h);
        // จับเมาส์หลังรู้ว่าลากจริง จับตั้งแต่กดแล้วการกดช่องเฉย ๆ ไม่ถึงปุ่ม
        if (h.moved && !was) box.current?.setPointerCapture(e.pointerId);
      },
      onPointerUp: () => finish(true),
      onPointerCancel: () => finish(false),
      onLostPointerCapture: () => finish(false),
    },
  };
}
