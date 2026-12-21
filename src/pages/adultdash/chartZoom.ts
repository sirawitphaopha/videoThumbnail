/* ซูมกับเลื่อนกราฟ Chart.js แบบแกนตัวเลข ของกราฟส่วนสูงกับรอบอก (BUGS ข้อ 946 พี่กัน "ขอปุ่มคอนโทลเเละสโคลวเมาส์เเล้วซุมได้ เลื่อนลากด้วยเมาส์ได้")
   หมุนล้อซูมรอบจุดที่ชี้ · กดค้างลากเพื่อเลื่อน · ไม่ออกนอกช่วงตอนเปิด ซูมได้ถึง 8 เท่า · เขียนเองแทนห้องสมุดเสริม */
import type { Chart } from "chart.js";

type Range = { min: number; max: number };
export type Zoom = { by: (f: number) => void; reset: () => void; dispose: () => void; moved: () => boolean };

const MAX = 8;

/** ผูกการซูมกับเลื่อนเข้ากับกราฟ · คืนตัวสั่งให้ปุ่มใช้ */
export function attachZoom(chart: Chart, el: HTMLCanvasElement, onChange: (zoomed: boolean) => void): Zoom {
  const base: Record<"x" | "y", Range> = { x: rangeOf(chart, "x"), y: rangeOf(chart, "y") };
  let drag: { x: number; y: number; r: Record<"x" | "y", Range> } | null = null;
  let dragged = false;
  const cur = () => ({ x: rangeOf(chart, "x"), y: rangeOf(chart, "y") });
  const apply = (r: Record<"x" | "y", Range>) => {
    for (const k of ["x", "y"] as const) {
      const o = chart.options.scales?.[k];
      if (o) Object.assign(o, fit(r[k], base[k]));
    }
    chart.update("none");
    const z = cur();
    onChange(span(z.x) < span(base.x) - 0.01 || span(z.y) < span(base.y) - 0.01);
  };
  /** ซูมรอบจุดค่า (vx, vy) f มากกว่า 1 คือซูมเข้า */
  const zoomAt = (vx: number, vy: number, f: number) => {
    const r = cur();
    const one = (a: Range, b: Range, v: number): Range => {
      const w = Math.min(span(b), Math.max(span(b) / MAX, span(a) / f));
      const t = span(a) ? (v - a.min) / span(a) : 0.5;
      return { min: v - w * t, max: v - w * t + w };
    };
    apply({ x: one(r.x, base.x, vx), y: one(r.y, base.y, vy) });
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const b = el.getBoundingClientRect();
    const vx = chart.scales.x?.getValueForPixel(e.clientX - b.left) ?? 0;
    const vy = chart.scales.y?.getValueForPixel(e.clientY - b.top) ?? 0;
    zoomAt(vx, vy, e.deltaY < 0 ? 1.25 : 0.8);
  };
  const down = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, r: cur() };
    dragged = false;
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    if (!dragged) el.setPointerCapture(e.pointerId);
    dragged = true;
    el.style.cursor = "grabbing";
    const sx = chart.scales.x;
    const sy = chart.scales.y;
    if (!sx || !sy) return;
    const kx = span(drag.r.x) / (sx.right - sx.left || 1);
    const ky = span(drag.r.y) / (sy.bottom - sy.top || 1);
    apply({
      x: { min: drag.r.x.min - dx * kx, max: drag.r.x.max - dx * kx },
      y: { min: drag.r.y.min + dy * ky, max: drag.r.y.max + dy * ky },
    });
  };
  const up = () => {
    drag = null;
    el.style.cursor = "";
  };
  el.addEventListener("wheel", wheel, { passive: false });
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  return {
    by: (f) => {
      const r = cur();
      zoomAt((r.x.min + r.x.max) / 2, (r.y.min + r.y.max) / 2, f);
    },
    reset: () => apply(base),
    // ลากจบแล้วไม่นับเป็นการกดจุด รายชื่อจะได้ไม่เปิดเอง
    moved: () => dragged,
    dispose: () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    },
  };
}

function rangeOf(chart: Chart, k: "x" | "y"): Range {
  const s = chart.scales[k];
  return { min: s?.min ?? 0, max: s?.max ?? 1 };
}

function span(r: Range): number {
  return r.max - r.min;
}

/** เลื่อนช่วงกลับเข้ากรอบตอนเปิด ไม่ให้ลากเลยขอบข้อมูล */
function fit(r: Range, b: Range): Range {
  const w = Math.min(span(r), span(b));
  const min = Math.min(Math.max(r.min, b.min), b.max - w);
  return { min, max: min + w };
}
