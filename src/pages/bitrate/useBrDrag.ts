/* ชี้ ลาก ซูม และหมุนล้อ บนกราฟบิตเรต (แยกจาก useBrMouse.tsx BUGS ข้อ 1194) */
import type { C3 } from "./brCtx";
import { HZ_MIN } from "./zoom";

/** ชี้ ลาก ซูม และหมุนล้อบนกราฟ */
export function useBrDrag(pg: C3) {
  const { plotRef, L, pw, S, total, setZoom, z0, z1, span, setSel, setVz, zoom, pin, dragRef, tOf, setHover, setPin } =
    pg;
  // ---------- เมาส์บนกราฟ ----------
  const pos = (e: React.MouseEvent) => {
    const rc = plotRef.current!.getBoundingClientRect();
    return { x: e.clientX - rc.left, y: e.clientY - rc.top };
  };
  const inPlot = (x: number) => x >= L && x <= L + pw;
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
  const pushZoom = (a: number, b: number) => {
    const lo = Math.max(0, a),
      hi = Math.min(total, b);
    if (hi - lo > 0.02) setZoom((z) => [...z, [lo, hi]]);
  };
  const zoomBy = (f: number, at?: number) => {
    const c = at ?? (z0 + z1) / 2;
    const w = Math.min(total, Math.max(0.2, span * f));
    if (w >= total - 1e-6) {
      setZoom([]);
      return;
    }
    const a = Math.max(0, Math.min(total - w, c - (c - z0) * (w / span)));
    setZoom((z) => [...z, [a, a + w]]);
  };
  const setSpan = (w: number) => {
    const ww = Math.max(HZ_MIN, Math.min(total, w));
    if (ww >= total - 1e-6) {
      setZoom([]);
      return;
    }
    const c = (z0 + z1) / 2;
    const a = Math.max(0, Math.min(total - ww, c - ww / 2));
    setZoom((z) => (z.length ? [...z.slice(0, -1), [a, a + ww]] : [[a, a + ww]]));
  };
  const resetZoom = () => {
    setZoom([]);
    setSel(null);
    setVz(1);
  };
  // ปุ่มช่วงซูมกับดรอปดาวน์ตอนหัวกราฟแคบใช้ค่าเดียวกัน · ช่วงที่ไม่ตรงปุ่มไหน ดรอปดาวน์ขึ้นความยาวช่วงที่ดู (BUGS ข้อ 103)
  const zKey = !zoom.length ? "all" : span <= 11 ? "10" : span <= 61 ? "60" : "x";
  const pickZ = (v: string) => preset(v === "all" ? null : Number(v));
  const preset = (w: number | null) => {
    if (!w || w >= total) {
      setZoom([]);
      return;
    }
    const c = pin ?? (z0 + z1) / 2;
    const a = Math.max(0, Math.min(total - w, c - w / 2));
    setZoom([[a, a + w]]);
  };
  const onDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || !S.n) return;
    const { x } = pos(e);
    if (!inPlot(x)) return;
    dragRef.current = { x, t: tOf(x), moved: false };
  };
  const onMove = (e: React.MouseEvent) => {
    if (!S.n) return;
    const { x, y } = pos(e);
    if (!inPlot(x)) {
      setHover(null);
      return;
    }
    setHover({ x, y, t: tOf(x) });
    const d = dragRef.current;
    if (d && e.buttons & 1) {
      if (Math.abs(x - d.x) > 4) d.moved = true;
      if (d.moved) {
        const t = tOf(x);
        setSel([Math.min(d.t, t), Math.max(d.t, t)]);
      }
    }
  };
  const onUp = (e: React.MouseEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || e.button !== 0) return;
    // ช่วงซูมคิดจากจุดที่กดลงกับจุดที่ปล่อย ไม่อ่านจากสถานะ sel ที่อาจยังเป็นค่าเก่าตอนปล่อยเมาส์
    const t = tOf(Math.max(L, Math.min(L + pw, pos(e).x)));
    if (d.moved) {
      pushZoom(Math.min(d.t, t), Math.max(d.t, t));
      setSel(null);
      return;
    }
    setPin(t);
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!S.n) return;
    const { x } = pos(e);
    if (!inPlot(x)) return;
    zoomBy(e.deltaY < 0 ? 0.5 : 2, tOf(x));
  };
  return {
    pos,
    inPlot,
    sampleAt,
    pushZoom,
    zoomBy,
    setSpan,
    resetZoom,
    zKey,
    pickZ,
    preset,
    onDown,
    onMove,
    onUp,
    onWheel,
  };
}
export type M1 = C3 & ReturnType<typeof useBrDrag>;
