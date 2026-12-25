/* ซูมแนวตั้ง แถบเลื่อนแนวตั้ง และการจับลากกราฟ (แยกจาก parts.tsx BUGS ข้อ 1194) */
import { useCallback, useEffect, useRef, useState } from "react";
import { minus } from "../common";
import { useLatestRef } from "../../../lib/useLatestRef";
import { useOnChange } from "../../../lib/useOnChange";

/** ขอบล่างของช่วงที่เห็น ไม่หลุดหัวท้ายแกน · k คือซูมกี่เท่า */
const clampB = (v: number, k: number) => Math.max(0, Math.min(1 - 1 / k, v));
/** ซูมแกนตั้งของกราฟเส้น z เท่า ขอบล่างของช่วงที่เห็น b เป็นสัดส่วน · ซูมแล้วคงกึ่งกลางเดิม */
export function useVRange(resetN: number) {
  const [z, setZRaw] = useState(1),
    [b, setB] = useState(0);
  const nowRef = useLatestRef(z);
  const setZ = useCallback(
    (k: number) => {
      const old = nowRef.current;
      if (k === old) return;
      setB((v) => clampB(v + 1 / old / 2 - 1 / k / 2, k));
      setZRaw(k);
    },
    [nowRef],
  );
  useOnChange([resetN], () => {
    setZRaw(1);
    setB(0);
  });
  const wheel = (e: React.WheelEvent) => {
    if (z <= 1 || e.ctrlKey) return;
    e.stopPropagation();
    setB((v) => clampB(v + (e.deltaY < 0 ? 0.25 : -0.25) / z, z));
  };
  return { z, b, setZ, setB, clampB, wheel };
}
export type VRange = ReturnType<typeof useVRange>;
/** ช่วงค่าของแกนตั้งตามซูม กับระยะเส้น ปกติไม่เกินราว 6 เส้น ช่วงกว้างกว่า 72 ใช้ระยะ 12 จึงได้มากกว่านั้น เช่นช่วง 120 dB ได้ 10 เส้น (AUDIT ข้อ 101) */
export const vWindow = (lo: number, hi: number, v: VRange) => {
  const f = hi - lo,
    l = lo + v.b * f,
    h = l + f / v.z;
  return { lo: l, hi: h, step: [1, 2, 5, 10, 12].find((k) => (h - l) / k <= 6) ?? 12 };
};
/** แถบเลื่อนช่วงแกนตั้ง ขึ้นเมื่อซูมเกิน 1 เท่า ทับขอบขวาของกราฟ ไม่ดันเนื้อหา */
export function VBar({
  v,
  right,
  top = 12,
  bottom = 12,
  dark,
}: {
  v: VRange;
  right: number;
  top?: number;
  bottom?: number;
  dark?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    drag = useRef(false);
  if (v.z <= 1) return null;
  const to = (y: number) => {
    const r = ref.current!.getBoundingClientRect();
    v.setB(v.clampB(1 - (y - r.top) / r.height - 1 / v.z / 2, v.z));
  };
  return (
    <div
      ref={ref}
      className={"spekvs" + (dark ? "" : " light")}
      style={{ top, bottom, right }}
      title="ลากเพื่อเลื่อนช่วงขึ้นลง หรือหมุนล้อเมาส์บนกราฟก็ได้"
      data-vbar
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = true;
        to(e.clientY);
      }}
      onPointerMove={(e) => {
        if (drag.current) to(e.clientY);
      }}
      onPointerUp={() => {
        drag.current = false;
      }}
      onPointerCancel={() => {
        drag.current = false;
      }}
    >
      <i style={{ height: 100 / v.z + "%", bottom: v.b * 100 + "%" }} />
    </div>
  );
}

/** กดเมาส์ลากบนกราฟที่ซูมอยู่ กราฟขยับตามมือ ซ้ายขวาคือเวลา ขึ้นลงคือแกนตั้ง · ไม่ได้ซูมแกนไหน แกนนั้นไม่ขยับ
    ขยับเกิน 3 จุดถึงเริ่มลาก กดเฉย ๆ ยังเป็นการชี้ตามเดิม · ปรับค่าเฟรมละครั้ง (พี่กันสั่ง 9 พ.ย. 2569 "เราขอเอาเมาส์กดลากได้ที ขอทุกกราฟที่ซูม") */
type GrabOpt = {
  canX: boolean;
  canY: boolean;
  span: number;
  center: number;
  z: number;
  b: number;
  left: number;
  right: number;
  top?: number;
  bottom?: number;
  onX?: (c: number) => void;
  onY?: (b: number) => void;
  onBusy?: (on: boolean) => void;
};
export function useGrab(o: GrabOpt) {
  const nowRef = useLatestRef(o);
  const st = useRef<{
    x: number;
    y: number;
    lx: number;
    ly: number;
    c: number;
    b: number;
    span: number;
    z: number;
    pw: number;
    ph: number;
    moved: boolean;
  } | null>(null);
  const raf = useRef(0);
  const [on, setOn] = useState(false);
  const apply = () => {
    raf.current = 0;
    const s = st.current,
      g = nowRef.current;
    if (!s) return;
    if (g.canX) g.onX?.(s.c - ((s.lx - s.x) / s.pw) * s.span);
    if (g.canY) g.onY?.(s.b + (s.ly - s.y) / s.ph / s.z);
  };
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const g = nowRef.current;
    if (
      e.button !== 0 ||
      (!g.canX && !g.canY) ||
      (e.target as HTMLElement).closest("button,input,a,[role=slider],.spekvs,.spektools")
    )
      return;
    const r = e.currentTarget.getBoundingClientRect();
    st.current = {
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      c: g.center,
      b: g.b,
      span: g.span,
      z: g.z,
      pw: Math.max(1, r.width - g.left - g.right),
      ph: Math.max(1, r.height - (g.top ?? 0) - (g.bottom ?? 0)),
      moved: false,
    };
  };
  /** คืนจริงเมื่อกดค้างอยู่ ตัวเรียกไม่ต้องทำเส้นชี้ต่อ */
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const s = st.current;
    if (!s) return false;
    s.lx = e.clientX;
    s.ly = e.clientY;
    if (!s.moved) {
      if (Math.hypot(s.lx - s.x, s.ly - s.y) < 3) return true;
      s.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setOn(true);
      nowRef.current.onBusy?.(true);
    }
    if (!raf.current) raf.current = requestAnimationFrame(apply);
    return true;
  };
  const end = () => {
    const s = st.current;
    if (!s) return;
    if (raf.current) {
      cancelAnimationFrame(raf.current);
      apply();
    }
    st.current = null;
    if (s.moved) {
      setOn(false);
      nowRef.current.onBusy?.(false);
    }
  };
  useEffect(
    () => () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    },
    [],
  );
  const pannable = o.canX || o.canY;
  return {
    move,
    cls: pannable ? "grabok" + (on ? " grabbing" : "") : "",
    props: {
      onPointerDown,
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        move(e);
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}
export type Grab = ReturnType<typeof useGrab>;

export function axisY(
  g: CanvasRenderingContext2D,
  x0: number,
  w: number,
  h: number,
  pad: number,
  lo: number,
  hi: number,
  step: number,
  unit: string,
) {
  g.font = "11px Sarabun, sans-serif";
  g.textAlign = "right";
  g.textBaseline = "middle";
  const top = Math.floor(hi / step) * step;
  for (let v = top; v >= lo; v -= step) {
    const y = pad + ((hi - v) / (hi - lo)) * (h - pad * 2);
    g.fillStyle = "#f3e2e9";
    g.fillRect(x0, Math.round(y), w - x0, 1);
    g.fillStyle = "#a88595";
    g.fillText(minus(String(v)) + (v === top ? " " + unit : ""), x0 - 4, y);
  }
}
