/* วาดกราฟลงแคนวาส เมาส์บนกราฟ ซูม แถบช่วงที่ซูม และตำแหน่งชี้
   แยกจาก BitrateClassic.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { useRef } from "react";
import type { V2 } from "./bvCtx";
import { useBvDraw } from "./useBvDraw";

export function useBvPlot(c: V2) {
  const {
    S,
    bars,
    box,
    cur,
    dragRef,
    holdRef,
    marks,
    mode,
    path,
    plotRef,
    sel,
    setCur,
    setGrad,
    setMarks,
    setSel,
    setShowCur,
    setTopBand,
    setTrack,
    setZoom,
    span,
    tOf,
    totalSec,
    track,
    z0,
    z1,
    zoom,
  } = c;
  useBvDraw(c);

  // ---------- เมาส์ ----------
  const xIn = (e: React.MouseEvent) => {
    const rc = plotRef.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(box.w, e.clientX - rc.left)), y: e.clientY - rc.top };
  };
  const sampleAt = (t: number) => {
    let lo = 0,
      hi = S.n - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (S.t1[m] <= t) lo = m + 1;
      else if (S.t0[m] > t) hi = m - 1;
      else return m;
    }
    return -1;
  };
  const onDown = (e: React.MouseEvent) => {
    if (!path || e.button !== 0) return;
    const { x } = xIn(e);
    dragRef.current = { x, t: tOf(x), moved: false };
  };
  const onMove = (e: React.MouseEvent) => {
    if (!path) return;
    const { x, y } = xIn(e);
    setTopBand(y >= 0 && y < 14);
    if (holdRef.current) holdRef.current = false;
    else if (track && S.n) setCur(tOf(x));
    const d = dragRef.current;
    if (d && e.buttons & 1) {
      if (Math.abs(x - d.x) > 3) d.moved = true;
      if (d.moved) {
        const t = tOf(x);
        setSel([Math.min(d.t, t), Math.max(d.t, t)]);
      }
    }
  };
  const onUp = (e: React.MouseEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!path || e.button !== 0 || !d || d.moved) return;
    if (e.ctrlKey && e.shiftKey && e.altKey) {
      const on = !(marks.avg && marks.max && marks.min);
      setMarks({ avg: on, max: on, min: on });
      return;
    }
    if (e.ctrlKey) {
      setMarks((m) => ({ ...m, avg: !m.avg }));
      return;
    }
    if (e.shiftKey) {
      setMarks((m) => ({ ...m, max: !m.max }));
      return;
    }
    if (e.altKey) {
      setMarks((m) => ({ ...m, min: !m.min }));
      return;
    }
    if (sel) setSel(null);
  };
  const pushZoom = (a: number, b: number) => {
    const lo = Math.max(0, a),
      hi = Math.min(totalSec, b);
    if (hi - lo > 0.001) setZoom((z) => [...z, [lo, hi]]);
    setSel(null);
  };
  const onContext = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!path) return;
    const t = tOf(xIn(e).x);
    // หนึ่งช่องต่อหนึ่งจุดภาพ ช่วงที่เห็น = ความยาวช่องตรงนั้น × ความกว้างกราฟเป็นจุดภาพ (คู่มือตัวจริง) · ต่อวินาทีบนกราฟกว้าง 600 จุดเห็น 600 วินาที
    // ซูมละเอียดกว่านั้นอยู่แล้วหรือไฟล์สั้นกว่านั้น ไม่เพิ่มชั้นซูมที่กว้างกว่าเดิม (เดิมกดตอนซูมอยู่กลายเป็นซูมออก AUDIT ข้อ 122) · ชิดขอบไฟล์เลื่อนช่วงเข้ามา ไม่หดช่วง
    if (e.ctrlKey && e.altKey && e.shiftKey) {
      const i = sampleAt(t);
      const w = Math.min(totalSec, (i >= 0 ? S.t1[i] - S.t0[i] : 1) * box.w);
      if (w >= span - 0.001) return;
      const a = Math.max(0, Math.min(totalSec - w, t - w / 2));
      pushZoom(a, a + w);
      return;
    }
    if (e.ctrlKey) {
      setTrack((v) => !v);
      return;
    }
    if (e.altKey) {
      setShowCur((v) => !v);
      return;
    }
    if (e.shiftKey) {
      setGrad((v) => !v);
      return;
    }
    if (sel && t >= sel[0] && t <= sel[1]) pushZoom(sel[0], sel[1]);
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!path || !S.n) return;
    if (e.deltaY < 0) {
      setZoom((z) => z.slice(0, -1));
      return;
    }
    const t = tOf(xIn(e).x);
    const w = span / 2;
    pushZoom(Math.max(0, Math.min(totalSec - w, t - w / 2)), Math.max(0, Math.min(totalSec - w, t - w / 2)) + w);
  };

  // ลากแถบช่วงที่ซูม · ความกว้างช่วงเท่าเดิม เลื่อนแค่ตำแหน่ง แทนที่ระดับซูมบนสุดของกอง (BUGS ข้อ 47)
  const barRef = useRef<HTMLDivElement>(null);
  const onBarDown = (e: React.MouseEvent) => {
    if (!zoom.length || !barRef.current || e.button !== 0) return;
    e.preventDefault();
    const r = barRef.current.getBoundingClientRect(),
      w = span;
    const tAt = (x: number) => ((x - r.left) / r.width) * totalSec;
    const t = tAt(e.clientX),
      off = t >= z0 && t <= z1 ? t - z0 : w / 2;
    const move = (cx: number) => {
      const a = Math.max(0, Math.min(totalSec - w, tAt(cx) - off));
      setZoom((z) => (z.length ? [...z.slice(0, -1), [a, a + w]] : z));
    };
    move(e.clientX);
    const mm = (ev: MouseEvent) => move(ev.clientX);
    const mu = () => {
      window.removeEventListener("mousemove", mm);
      window.removeEventListener("mouseup", mu);
    };
    window.addEventListener("mousemove", mm);
    window.addEventListener("mouseup", mu);
  };

  const ci = cur == null ? -1 : sampleAt(cur);
  const curBar = cur == null ? null : (bars.find((b) => cur >= b.t0 && cur < b.t1) ?? null);
  const curType = mode === "frm" && ci >= 0 ? S.typ[ci] : "";
  const jumpI = (back: boolean) => {
    if (!S.n || cur == null) return;
    let i = ci < 0 ? 0 : ci;
    for (i += back ? -1 : 1; i >= 0 && i < S.n; i += back ? -1 : 1) if (S.typ[i] === "I") break;
    if (i < 0 || i >= S.n) return;
    const t = S.t0[i] + 0.0001;
    holdRef.current = true;
    setCur(t);
    if (t < z0 || t > z1) {
      const w = span;
      const a = Math.max(0, Math.min(totalSec - w, t - w / 2));
      setZoom((z) => (z.length ? [...z.slice(0, -1), [a, a + w]] : z));
    }
  };
  return {
    xIn,
    sampleAt,
    onDown,
    onMove,
    onUp,
    pushZoom,
    onContext,
    onWheel,
    barRef,
    onBarDown,
    ci,
    curBar,
    curType,
    jumpI,
  };
}
