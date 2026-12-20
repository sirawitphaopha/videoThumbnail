/* เมาส์ ล้อ และแป้นพิมพ์ของตัวครอประดับจุดภาพ (BUGS ข้อ 741)
   ลากขอบปรับ ลากในกรอบย้ายกรอบ ลากนอกกรอบ คลิกขวา หรือกด Space ลากเลื่อนภาพ ล้อเมาส์ซูม ลูกศรขยับ 1 จุด Shift 5 จุด */
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { dragged, hitAt, zoomView, type Edge, type Frame, type Mode, type View } from "./pixelStage";
import type { PixelCrop } from "./usePixelCrop";

type Drag =
  { mode: Edge | "move"; x: number; y: number; from: Frame } | { mode: "pan"; x: number; y: number; from: View };
const CURSOR: Record<Mode, string> = {
  left: "ew-resize",
  right: "ew-resize",
  top: "ns-resize",
  bottom: "ns-resize",
  move: "grab",
  pan: "grab",
};
const typing = (e: KeyboardEvent, more: string[] = []) =>
  ["INPUT", "TEXTAREA", "SELECT", ...more].includes((e.target as HTMLElement | null)?.tagName ?? "");
/** ผืนวาดอยู่บนสุดของจอไหม มีหน้าต่างอื่นทับหรือเลื่อนพ้นจอไปแล้วลูกศรไม่ขยับกรอบ */
function onTop(cv: HTMLCanvasElement | null): boolean {
  const r = cv?.getBoundingClientRect();
  return !!r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === cv;
}

export function usePixelInput(c: PixelCrop) {
  const { canvasRef, viewRef, mouseRef, nat } = c;
  const dragRef = useRef<Drag | null>(null);
  const spaceRef = useRef(false);
  const latest = useRef(c);
  useEffect(() => {
    latest.current = c;
  });

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !nat) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect(),
        k = e.deltaY < 0 ? 1.25 : 0.8;
      latest.current.setView(zoomView(viewRef.current, e.clientX - r.left, e.clientY - r.top, k));
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  }, [nat, canvasRef, viewRef]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const cv = canvasRef.current,
        { edge, adjust } = latest.current;
      if (typing(e) || !onTop(cv)) return;
      if (e.code === "Space" && !typing(e, ["BUTTON"])) {
        spaceRef.current = true;
        if (cv) cv.style.cursor = "grab";
        e.preventDefault();
        return;
      }
      const [less, more] = edge === "left" || edge === "right" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
      const d = e.key === less ? -1 : e.key === more ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      adjust(edge, d * (e.shiftKey ? 5 : 1));
    };
    const release = () => {
      spaceRef.current = false;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") release();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [canvasRef]);

  /** จุดบนผืนวาด กับจุดบนรูปจริง */
  const at = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(),
      v = viewRef.current;
    const px = e.clientX - r.left,
      py = e.clientY - r.top;
    return { px, py, x: (px - v.ox) / v.s, y: (py - v.oy) / v.s };
  };
  const modeAt = (px: number, py: number): Mode => (spaceRef.current ? "pan" : hitAt(c.frame, viewRef.current, px, py));
  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!nat || e.button > 2) return;
    const q = at(e),
      mode = e.button === 0 ? modeAt(q.px, q.py) : "pan";
    if (mode === "pan") dragRef.current = { mode, x: e.clientX, y: e.clientY, from: viewRef.current };
    else {
      dragRef.current = { mode, x: q.x, y: q.y, from: c.frame };
      if (mode !== "move") c.setEdge(mode);
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ตัวชี้หายไปแล้ว ลากต่อในผืนวาดได้ตามปกติ */
    }
    e.preventDefault();
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!nat) return;
    const q = at(e),
      d = dragRef.current;
    mouseRef.current = { x: q.x, y: q.y };
    if (!d) {
      e.currentTarget.style.cursor = CURSOR[modeAt(q.px, q.py)];
      c.paintHud();
    } else if (d.mode === "pan")
      c.setView({ ...d.from, ox: d.from.ox + e.clientX - d.x, oy: d.from.oy + e.clientY - d.y });
    else c.setFrame(dragged(d.from, d.mode, q.x - d.x, q.y - d.y, nat));
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    e.currentTarget.style.cursor = "default";
  };
  const onPointerLeave = () => {
    mouseRef.current = null;
    c.paintHud();
  };
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave };
}
