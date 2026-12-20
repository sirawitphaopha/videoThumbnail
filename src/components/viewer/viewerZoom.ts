/* พื้นที่วางรูป ซูม ลาก และสัมผัสของตัวดูรูปเต็มจอ · สูตรยกจากต้นฉบับ สกิล image-viewer ห้ามเปลี่ยน · ไม่มี hook */
import type { MouseEvent, TouchEvent, TouchList, WheelEvent } from "react";
import type { ViewerState } from "./useViewerState";
import { panelW, stop } from "./viewerBase";

export function viewerZoom(s: ViewerState) {
  const {
    scale,
    setScale,
    tx,
    setTx,
    ty,
    setTy,
    setRot,
    setDragging,
    showInfo,
    dim,
    view,
    barPos,
    drag,
    touch,
    imgRef,
    closeMenus,
    dismissPopups,
  } = s;
  const vw = view.w,
    vh = view.h;
  // เปิดแผงข้อมูล → ดันพื้นที่รูปไปทางซ้าย (ไม่ทับรูป)
  const availW = showInfo ? Math.max(360, vw - panelW) : vw;
  // 🚨 ต่างจากต้นฉบับ TB — กันพื้นที่ล่างไว้ให้แถบควบคุม (พี่กันทัก 29 ส.ค. 2569 ว่าแถบบังรูป)
  //    ต้นฉบับกางรูป 84% ของความสูงจอโดยไม่รู้ว่ามีแถบลอยอยู่ ขอบล่างรูปเลยมุดใต้แถบ
  //    ตรงนี้หักพื้นที่แถบออกก่อน แล้วให้รูปอยู่กึ่งกลางเฉพาะส่วนที่เหลือ
  const vertical = barPos === "left" || barPos === "right";
  const BAR_SPACE = 82; // แถบแนวนอน: สูง 56 + ห่างขอบ 22 + เผื่อ
  const BAR_WIDE = 74; // แถบแนวตั้ง: กว้าง 52 + ห่างขอบ 22
  // หักพื้นที่เฉพาะด้านที่แถบอยู่จริง ด้านอื่นได้พื้นที่เต็ม
  const usableW = Math.max(260, availW - (vertical ? BAR_WIDE : 0));
  const availH = Math.max(240, vh - (vertical ? 0 : BAR_SPACE));
  // จุดกึ่งกลางเลื่อนหนีด้านที่แถบอยู่ ไม่งั้นรูปยังทับแถบเหมือนเดิม
  const cx = barPos === "left" ? BAR_WIDE + usableW / 2 : usableW / 2;
  const cy = barPos === "top" ? BAR_SPACE + availH / 2 : availH / 2;
  const maxW = usableW * 0.92;
  const maxH = availH * 0.94;
  const fitRatio = dim && dim.w && dim.h ? Math.min(maxW / dim.w, maxH / dim.h, 1) : 1;
  // ซูม: ล้อ/นิ้ว ลึกได้ถึง ~8000% (เห็นพิกเซล) · ปุ่ม/แถบเลือก สูงสุด 4000%
  const clamp = (s: number) => Math.max(0.1 / fitRatio, Math.min(80 / fitRatio, s));

  // ── ขอบเขตการลาก (กันรูปหลุดออกนอกจอ) ──
  const baseSize = () => {
    const el = imgRef.current; // ขนาดที่เรนเดอร์จริง — ถูกต้องทุกชนิดรูป รวม SVG ที่ naturalWidth ไม่ตรงขนาดจริง
    if (el && el.offsetWidth && el.offsetHeight) return { w: el.offsetWidth, h: el.offsetHeight };
    if (!dim || !dim.w || !dim.h) return { w: maxW, h: maxH };
    const r = Math.min(maxW / dim.w, maxH / dim.h, 1);
    return { w: dim.w * r, h: dim.h * r };
  };
  const clampPan = (x: number, y: number, s: number): [number, number] => {
    const b = baseSize();
    const limX = Math.max(0, (b.w * s) / 2 - usableW / 2);
    const limY = Math.max(0, (b.h * s) / 2 - availH / 2);
    return [Math.max(-limX, Math.min(limX, x)), Math.max(-limY, Math.min(limY, y))];
  };

  // ── ซูมโดยยึด "จุด" (เมาส์/ดับเบิลคลิก) ให้อยู่กับที่ + ไม่ลอยตอนสุดสเกล ──
  const zoomAt = (clientX: number, clientY: number, ns: number) => {
    const k = ns / scale;
    const mx = clientX - cx,
      my = clientY - cy;
    let nx: number, ny: number;
    if (ns <= 1.0001) {
      nx = 0;
      ny = 0;
    } // ย่อจนพอดี → กึ่งกลางเป๊ะ
    else {
      nx = tx * k + mx * (1 - k);
      ny = ty * k + my * (1 - k);
    } // k=1 (สุดสเกล) → ไม่ขยับ = ไม่ลอย
    [nx, ny] = clampPan(nx, ny, ns);
    setScale(ns);
    setTx(nx);
    setTy(ny);
  };
  const onWheel = (e: WheelEvent) => {
    zoomAt(e.clientX, e.clientY, clamp(scale * (e.deltaY < 0 ? 1.12 : 0.89)));
  };
  /** ดับเบิลคลิก → ซูมเข้า (อย่างน้อย 200% หรือ 100% พิกเซลจริง) ↔ พอดีจอ */
  const onDblClick = (e: MouseEvent) => {
    stop(e);
    if (scale > 1.05) fit();
    else zoomAt(e.clientX, e.clientY, clamp(Math.max(2, 1 / fitRatio)));
  };
  // ลากเลื่อนภาพด้วยคลิกซ้ายเท่านั้น คลิกขวาไม่ลาก (ชั้นหนัง BUGS ข้อ 203.50 "ปุ่มที่เอาไว้เลื่อนภาพคือคลิกซ้ายค้าเท่านั้น ไม่รวมกดคลิกขวา")
  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    closeMenus();
    drag.current = { x: e.clientX, y: e.clientY, tx, ty };
    setDragging(true);
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!drag.current) return;
    const [nx, ny] = clampPan(
      drag.current.tx + (e.clientX - drag.current.x),
      drag.current.ty + (e.clientY - drag.current.y),
      scale,
    );
    setTx(nx);
    setTy(ny);
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };
  const fit = (e?: MouseEvent) => {
    stop(e);
    dismissPopups();
    setScale(1);
    setTx(0);
    setTy(0);
    setRot(0);
  };
  const zoomTo = (s: number) => {
    const ns = clamp(s);
    const [nx, ny] = clampPan(0, 0, ns);
    setScale(ns);
    setTx(nx);
    setTy(ny);
  };
  /** % จริง: scale=1 คือ "พอดีจอ" (รูปใหญ่อาจ ~30%) · 100% คือ 1:1 พิกเซลจริง */
  const zoomToPct = (p: number) => {
    const ns = clamp(p / 100 / fitRatio);
    const [nx, ny] = clampPan(0, 0, ns);
    setScale(ns);
    setTx(nx);
    setTy(ny);
  };
  const pct = Math.round(scale * fitRatio * 100);

  // ── สัมผัส (มือถือ/แท็บเล็ต): สองนิ้ว = จีบซูม · นิ้วเดียว = เลื่อน ──
  const dist2 = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid2 = (t: TouchList) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  const onTouchStart = (e: TouchEvent) => {
    closeMenus();
    if (e.touches.length === 2) touch.current = { mode: "pinch", d: dist2(e.touches), s: scale };
    else if (e.touches.length === 1)
      touch.current = { mode: "pan", x: e.touches[0].clientX, y: e.touches[0].clientY, tx, ty };
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = touch.current;
    if (!t) return;
    if (t.mode === "pinch" && e.touches.length === 2) {
      e.preventDefault();
      const m = mid2(e.touches);
      zoomAt(m.x, m.y, clamp((t.s ?? 1) * (dist2(e.touches) / (t.d || 1))));
    } else if (t.mode === "pan" && e.touches.length === 1) {
      e.preventDefault();
      const [nx, ny] = clampPan(
        (t.tx ?? 0) + (e.touches[0].clientX - (t.x ?? 0)),
        (t.ty ?? 0) + (e.touches[0].clientY - (t.y ?? 0)),
        scale,
      );
      setTx(nx);
      setTy(ny);
    }
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (e.touches.length === 0) touch.current = null;
    else if (e.touches.length === 1)
      touch.current = { mode: "pan", x: e.touches[0].clientX, y: e.touches[0].clientY, tx, ty };
  };
  return {
    vertical,
    usableW,
    availH,
    cx,
    cy,
    maxW,
    maxH,
    fitRatio,
    baseSize,
    onWheel,
    onDblClick,
    onMouseDown,
    onMouseMove,
    endDrag,
    fit,
    zoomTo,
    zoomToPct,
    pct,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
  };
}

export type ViewerZoom = ReturnType<typeof viewerZoom>;
