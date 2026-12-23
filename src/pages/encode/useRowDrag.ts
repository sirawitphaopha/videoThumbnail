/* ลากที่จับหน้าแถวเพื่อสลับลำดับ หรือกดลูกศรขึ้นลงที่ที่จับ (BUGS ข้อ 1069)
   เส้นบอกจุดที่จะวางอยู่ระหว่างแถว ลากชิดขอบแล้วรายการเลื่อนเอง · ปล่อยแล้วค่อยบอก Rust ครั้งเดียว */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { scrollerOf } from "../../lib/nearRows";

/** ระยะจากขอบกล่องที่เริ่มเลื่อนเอง กับความเร็วต่อเฟรม */
const EDGE = 36,
  SPEED = 10;

export type Drag = { id: string; /** จะไปอยู่หน้าแถวที่เท่าไหร่ */ at: number };

export function useRowDrag(list: RefObject<HTMLElement | null>, ids: string[], move: (id: string, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const latest = useRef({ ids, move, drag });
  useEffect(() => {
    latest.current = { ids, move, drag };
  });

  /** ปลายนิ้วอยู่ช่องไหน นับจากครึ่งแถว */
  const slotAt = (y: number) => {
    const rows = [...(list.current?.children ?? [])];
    const i = rows.findIndex((r) => {
      const b = r.getBoundingClientRect();
      return y < b.top + b.height / 2;
    });
    return i < 0 ? rows.length : i;
  };

  const grab = useCallback((id: string, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const grip = e.currentTarget,
      box = list.current && scrollerOf(list.current);
    let y = e.clientY,
      frame = 0;
    grip.setPointerCapture(e.pointerId);
    setDrag({ id, at: slotAt(y) });
    const roll = () => {
      if (box) {
        const b = box.getBoundingClientRect();
        if (y < b.top + EDGE) box.scrollTop -= SPEED;
        else if (y > b.bottom - EDGE) box.scrollTop += SPEED;
      }
      setDrag((d) => {
        const at = slotAt(y);
        return d && d.at !== at ? { id, at } : d;
      });
      frame = requestAnimationFrame(roll);
    };
    frame = requestAnimationFrame(roll);
    const moved = (ev: PointerEvent) => {
      y = ev.clientY;
    };
    const end = (ev: PointerEvent) => {
      cancelAnimationFrame(frame);
      grip.removeEventListener("pointermove", moved);
      grip.removeEventListener("pointerup", end);
      grip.removeEventListener("pointercancel", end);
      const { ids, move } = latest.current,
        from = ids.indexOf(id),
        slot = slotAt(y),
        to = slot > from ? slot - 1 : slot;
      setDrag(null);
      if (ev.type === "pointerup" && from >= 0 && to !== from) move(id, to);
    };
    grip.addEventListener("pointermove", moved);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
    // slotAt อ่านจาก list ที่เป็นชิ้นเดิมตลอด
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nudge = useCallback((id: string, e: React.KeyboardEvent) => {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const { ids, move } = latest.current,
      to = ids.indexOf(id) + step;
    if (to >= 0 && to < ids.length) move(id, to);
  }, []);
  return { drag, grab, nudge };
}
