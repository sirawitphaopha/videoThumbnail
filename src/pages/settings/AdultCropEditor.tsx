/* ครอปละเอียดระดับจุดภาพ รีดีไซต์ใหม่ (BUGS ข้อ 662 · แนวคิดสำคัญจาก D:\งาน claude\ครอปปกเอง.html)
   ใช้พื้นที่ภาพเต็มเป็นแคนวาส ซูม/เลื่อนภาพได้ ลากขอบหรือกลางกรอบได้ ลูกศรขยับ 1 จุด Shift 5 จุด
   มีตารางจุดภาพตอนซูมตั้งแต่ 8 เท่า แผงขอบที่เลือกพร้อมปุ่มเลื่อน และตัวอย่างภาพที่จะได้
   ไม่ได้ยกส่วนตรวจปก/ไฮไลต์/รายการปกจากต้นแบบมา · บันทึกแล้วยืนยันและจับคู่ปกเหมือนเดิม */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Dialog from "../../components/Dialog";
import { IbBack, IbCrop, IbJumpEnd, IbJumpStart, IbNext, IbSave, IbSnapEnd, IbZoomIn, IbZoomOut, IcClose, IcExpand, IcToBottom, IcToTop } from "../../components/icons";

const FRONT_RATIO = 0.705;
const TOL = 9;
const MIN = 1;

type Edge = "left" | "right" | "top" | "bottom";
type Mode = Edge | "move" | "pan";
type View = { s: number; ox: number; oy: number };
type Drag =
  | { mode: Edge | "move"; sx: number; sy: number; l: number; r: number; t: number; b: number }
  | { mode: "pan"; sx: number; sy: number; ox: number; oy: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const NUDGE = [-10, -5, -2, -1, 1, 2, 5, 10];

export default function AdultCropEditor(p: { code: string; src: string; x: number; w: number; y?: number; h?: number; width?: number; height?: string; onClose: () => void; onSave: (x: number, w: number, y: number, h: number) => Promise<void> }) {
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [right, setRight] = useState(0);
  const [top, setTop] = useState(0);
  const [bottom, setBottom] = useState(0);
  const [edge, setEdge] = useState<Edge>("left");
  const [busy, setBusy] = useState(false);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const natRef = useRef<{ w: number; h: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const prevRef = useRef<HTMLCanvasElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<View>({ s: 1, ox: 0, oy: 0 });
  const fillRef = useRef(true);
  const dragRef = useRef<Drag | null>(null);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);
  const spaceRef = useRef(false);
  const drawRef = useRef<() => void>(() => {});
  const fillViewRef = useRef<() => void>(() => {});
  const refitRef = useRef<() => void>(() => {});
  const cropRef = useRef({ left: 0, right: 0, top: 0, bottom: 0 });
  const initRef = useRef<{ l: number; r: number; t: number; b: number } | null>(null);
  cropRef.current = { left, right, top, bottom };

  const paintHud = () => {
    const el = hudRef.current;
    if (!el) return;
    const v = viewRef.current;
    let text = `ซูม ${v.s.toFixed(v.s < 2 ? 2 : 1)} เท่า`;
    const m = mouseRef.current;
    const n = natRef.current;
    if (m && n && m.x >= 0 && m.x < n.w && m.y >= 0 && m.y < n.h) text += ` · x ${Math.floor(m.x)} y ${Math.floor(m.y)}`;
    el.textContent = text;
  };

  const draw = () => {
    const cv = canvasRef.current, img = imgRef.current, n = natRef.current;
    if (!cv || !img || !n) return;
    const dpr = window.devicePixelRatio || 1;
    const W = cv.width / dpr, H = cv.height / dpr;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const v = viewRef.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0d0a0c";
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = v.s < 2;
    ctx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * v.ox, dpr * v.oy);
    ctx.drawImage(img, 0, 0, n.w, n.h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ix = v.ox, iy = v.oy, iw = n.w * v.s, ih = n.h * v.s;
    if (v.s >= 8) {
      const x0 = Math.max(0, Math.floor((0 - v.ox) / v.s)), x1 = Math.min(n.w, Math.ceil((W - v.ox) / v.s));
      const y0 = Math.max(0, Math.floor((0 - v.oy) / v.s)), y1 = Math.min(n.h, Math.ceil((H - v.oy) / v.s));
      ctx.beginPath();
      for (let x = x0; x <= x1; x++) { const sx = v.ox + x * v.s; ctx.moveTo(sx, Math.max(iy, 0)); ctx.lineTo(sx, Math.min(iy + ih, H)); }
      for (let y = y0; y <= y1; y++) { const sy = v.oy + y * v.s; ctx.moveTo(Math.max(ix, 0), sy); ctx.lineTo(Math.min(ix + iw, W), sy); }
      ctx.strokeStyle = "rgba(0,0,0,.2)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const lx = v.ox + left * v.s, rx = v.ox + right * v.s, ty = v.oy + top * v.s, by = v.oy + bottom * v.s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.rect(lx, ty, rx - lx, by - ty);
    ctx.fillStyle = "rgba(0,0,0,.52)";
    ctx.fill("evenodd");
    ctx.restore();
    const css = getComputedStyle(cv);
    const accent = css.getPropertyValue("--accent").trim() || "#ff5fa2";
    const ink = css.getPropertyValue("--accent-ink").trim() || "#a52960";
    // วาดกรอบเยื้องเข้าในภาพเล็กน้อยและจุดจับไม่ให้โดนขอบพื้นที่ตัด กรอบจึงเห็นเป็นสี่เหลี่ยมครบสี่ด้านเสมอ (BUGS ข้อ 662.25)
    const pad = 1.5;
    const blx = lx + pad, brx = rx - pad, bty = ty + pad, bby = by - pad;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(blx, bty, Math.max(0, brx - blx), Math.max(0, bby - bty));
    const markEdge = () => {
      ctx.beginPath();
      if (edge === "left") { ctx.moveTo(blx, bty); ctx.lineTo(blx, bby); }
      else if (edge === "right") { ctx.moveTo(brx, bty); ctx.lineTo(brx, bby); }
      else if (edge === "top") { ctx.moveTo(blx, bty); ctx.lineTo(brx, bty); }
      else { ctx.moveTo(blx, bby); ctx.lineTo(brx, bby); }
    };
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    markEdge();
    ctx.stroke();
    for (const [k, x0, y0] of [["left", blx, (bty + bby) / 2], ["right", brx, (bty + bby) / 2], ["top", (blx + brx) / 2, bty], ["bottom", (blx + brx) / 2, bby]] as [Edge, number, number][]) {
      const x = clamp(x0, 10, W - 10), y = clamp(y0, 10, H - 10);
      ctx.beginPath();
      ctx.arc(x, y, edge === k ? 8.5 : 7, 0, Math.PI * 2);
      ctx.fillStyle = edge === k ? accent : "#fff";
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    paintHud();
  };
  drawRef.current = draw;

  const fillView = () => {
    const vw = viewerRef.current, n = natRef.current;
    if (!vw || !n) return;
    const w = vw.clientWidth, h = vw.clientHeight;
    if (w <= 0 || h <= 0) return;
    const c = cropRef.current;
    const s = Math.max(w / n.w, h / n.h);
    const ox = clamp(w / 2 - ((c.left + c.right) / 2) * s, w - n.w * s, 0);
    const oy = clamp(h / 2 - ((c.top + c.bottom) / 2) * s, h - n.h * s, 0);
    viewRef.current = { s, ox, oy };
    fillRef.current = true;
    drawRef.current();
  };
  fillViewRef.current = fillView;
  refitRef.current = () => {
    if (fillRef.current) fillView();
    else drawRef.current();
  };

  const fitWindow = () => {
    const cv = canvasRef.current, vw = viewerRef.current, n = natRef.current;
    if (!cv || !vw || !n) return;
    const dlg = cv.closest(".dlg") as HTMLElement | null;
    if (!dlg) return;
    const wOver = dlg.clientWidth - vw.clientWidth;
    const hOver = dlg.clientHeight - vw.clientHeight;
    const maxW = Math.max(600, window.innerWidth - 48);
    const maxH = Math.max(420, window.innerHeight - 48);
    const availW = maxW - wOver, availH = maxH - hOver;
    if (availW <= 0 || availH <= 0) return;
    const s = Math.min(availW / n.w, availH / n.h);
    const w = Math.min(maxW, Math.round(n.w * s + wOver));
    const h = Math.min(maxH, Math.round(n.h * s + hOver));
    setBoxSize((prev) => (prev && Math.abs(prev.w - w) < 2 && Math.abs(prev.h - h) < 2 ? prev : { w, h }));
  };

  const zoomAt = (cx: number, cy: number, factor: number) => {
    const v = viewRef.current;
    const ns = clamp(v.s * factor, 0.05, 64);
    if (ns === v.s) return;
    const ix = (cx - v.ox) / v.s, iy = (cy - v.oy) / v.s;
    viewRef.current = { s: ns, ox: cx - ix * ns, oy: cy - iy * ns };
    fillRef.current = false;
    drawRef.current();
  };

  useEffect(() => {
    let live = true;
    setNat(null);
    setBoxSize(null);
    natRef.current = null;
    imgRef.current = null;
    const im = new Image();
    im.onload = () => {
      if (!live) return;
      imgRef.current = im;
      const n = { w: im.naturalWidth, h: im.naturalHeight };
      natRef.current = n;
      setNat(n);
      setLeft(clamp(Math.round(p.x * n.w), 0, n.w - MIN));
      setRight(clamp(Math.round((p.x + p.w) * n.w), 1, n.w));
      setTop(clamp(Math.round((p.y ?? 0) * n.h), 0, n.h - MIN));
      setBottom(clamp(Math.round(((p.y ?? 0) + (p.h ?? 1)) * n.h), 1, n.h));
      initRef.current = { l: clamp(Math.round(p.x * n.w), 0, n.w - MIN), r: clamp(Math.round((p.x + p.w) * n.w), 1, n.w), t: clamp(Math.round((p.y ?? 0) * n.h), 0, n.h - MIN), b: clamp(Math.round(((p.y ?? 0) + (p.h ?? 1)) * n.h), 1, n.h) };
      fillRef.current = true;
    };
    im.src = p.src;
    return () => { live = false; };
  }, [p.src, p.x, p.w, p.y, p.h]);

  useEffect(() => {
    const vw = viewerRef.current, cv = canvasRef.current;
    if (!vw || !cv || !nat) return;
    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = vw.clientWidth, h = vw.clientHeight;
      if (w <= 0 || h <= 0) return;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      refitRef.current();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(vw);
    return () => ro.disconnect();
  }, [nat]);

  useEffect(() => {
    if (!nat) return;
    const id = requestAnimationFrame(fitWindow);
    window.addEventListener("resize", fitWindow);
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", fitWindow); };
  }, [nat]);

  useEffect(() => { drawRef.current(); }, [nat, left, right, top, bottom, edge]);

  useEffect(() => {
    const cv = prevRef.current, img = imgRef.current;
    if (!cv || !img || !nat) return;
    const w = Math.max(1, right - left), h = Math.max(1, bottom - top);
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, left, top, w, h, 0, 0, w, h);
  }, [nat, left, right, top, bottom]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      if (!natRef.current) return;
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.25 : 0.8);
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  }, [nat]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tg = e.target as HTMLElement | null;
      if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT" || tg.tagName === "BUTTON")) return;
      spaceRef.current = true;
      if (canvasRef.current) canvasRef.current.style.cursor = "grab";
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") spaceRef.current = false; };
    const blur = () => { spaceRef.current = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);

  const adjust = (e: Edge, d: number) => {
    const n = natRef.current;
    if (!n) return;
    if (e === "left") setLeft((v) => clamp(v + d, 0, right - MIN));
    else if (e === "right") setRight((v) => clamp(v + d, left + MIN, n.w));
    else if (e === "top") setTop((v) => clamp(v + d, 0, bottom - MIN));
    else setBottom((v) => clamp(v + d, top + MIN, n.h));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement | null;
      if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT")) return;
      const step = e.shiftKey ? 5 : 1;
      let d = 0;
      if (edge === "left" || edge === "right") d = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      else d = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      if (!d) return;
      e.preventDefault();
      adjust(edge, d);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const imgPoint = (e: { clientX: number; clientY: number }) => {
    const cv = canvasRef.current;
    const v = viewRef.current;
    const r = cv?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0, px: 0, py: 0 };
    const px = e.clientX - r.left, py = e.clientY - r.top;
    return { x: (px - v.ox) / v.s, y: (py - v.oy) / v.s, px, py };
  };

  const hitAt = (clientX: number, clientY: number): Mode => {
    const cv = canvasRef.current, n = natRef.current;
    if (!cv || !n) return "pan";
    const r = cv.getBoundingClientRect();
    const px = clientX - r.left, py = clientY - r.top;
    const v = viewRef.current;
    const lx = v.ox + left * v.s, rx = v.ox + right * v.s, ty = v.oy + top * v.s, by = v.oy + bottom * v.s;
    const inside = px > lx && px < rx && py > ty && py < by;
    const cand: { k: Edge; d: number }[] = [];
    const wpx = rx - lx, hpx = by - ty;
    if (!inside || wpx > TOL * 3) {
      if (py >= ty - TOL && py <= by + TOL) {
        cand.push({ k: "left", d: Math.abs(px - lx) }, { k: "right", d: Math.abs(px - rx) });
      }
    }
    if (!inside || hpx > TOL * 3) {
      if (px >= lx - TOL && px <= rx + TOL) {
        cand.push({ k: "top", d: Math.abs(py - ty) }, { k: "bottom", d: Math.abs(py - by) });
      }
    }
    const best = cand.filter((c) => c.d <= TOL).sort((a, b) => a.d - b.d)[0];
    if (best) return best.k;
    return inside ? "move" : "pan";
  };

  const startDrag = (mode: Mode, e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current, n = natRef.current;
    if (!cv || !n) return;
    if (mode === "pan") dragRef.current = { mode: "pan", sx: e.clientX, sy: e.clientY, ox: viewRef.current.ox, oy: viewRef.current.oy };
    else {
      const q = imgPoint(e);
      dragRef.current = { mode, sx: q.x, sy: q.y, l: left, r: right, t: top, b: bottom };
      if (mode !== "move") setEdge(mode);
    }
    try { cv.setPointerCapture(e.pointerId); } catch { /* ปล่อยผ่าน */ }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!natRef.current) return;
    if (e.button === 1 || e.button === 2 || spaceRef.current) { startDrag("pan", e); e.preventDefault(); return; }
    if (e.button !== 0) return;
    startDrag(hitAt(e.clientX, e.clientY), e);
    e.preventDefault();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current, n = natRef.current;
    if (!cv || !n) return;
    const q = imgPoint(e);
    mouseRef.current = { x: q.x, y: q.y };
    const d = dragRef.current;
    if (!d) {
      const mode = spaceRef.current ? "pan" : hitAt(e.clientX, e.clientY);
      cv.style.cursor = mode === "move" ? "grab" : mode === "pan" ? "grab" : mode === "left" || mode === "right" ? "ew-resize" : "ns-resize";
      paintHud();
      return;
    }
    if (d.mode === "pan") {
      const v = viewRef.current;
      const ox = d.ox + (e.clientX - d.sx), oy = d.oy + (e.clientY - d.sy);
      viewRef.current = { ...v, ox, oy };
      fillRef.current = false;
      drawRef.current();
      return;
    }
    const dx = q.x - d.sx, dy = q.y - d.sy;
    if (d.mode === "move") {
      const w = d.r - d.l, h = d.b - d.t;
      const nl = clamp(Math.round(d.l + dx), 0, n.w - w), nt = clamp(Math.round(d.t + dy), 0, n.h - h);
      setLeft(nl); setRight(nl + w); setTop(nt); setBottom(nt + h);
    } else if (d.mode === "left") setLeft(clamp(Math.round(d.l + dx), 0, d.r - MIN));
    else if (d.mode === "right") setRight(clamp(Math.round(d.r + dx), d.l + MIN, n.w));
    else if (d.mode === "top") setTop(clamp(Math.round(d.t + dy), 0, d.b - MIN));
    else setBottom(clamp(Math.round(d.b + dy), d.t + MIN, n.h));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (canvasRef.current) canvasRef.current.style.cursor = "default";
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ปล่อยผ่าน */ }
  };

  const focusEdge = () => {
    const vw = viewerRef.current, n = natRef.current;
    if (!vw || !n) return;
    const w = vw.clientWidth, h = vw.clientHeight;
    const ex = edge === "left" ? left : edge === "right" ? right : (left + right) / 2;
    const ey = edge === "top" ? top : edge === "bottom" ? bottom : (top + bottom) / 2;
    // แค่เลื่อนภาพไปหาขอบที่เลือก ไม่เปลี่ยนระดับซูม (BUGS ข้อ 662.16)
    const s = viewRef.current.s;
    const ox = w / 2 - ex * s;
    const oy = h / 2 - ey * s;
    viewRef.current = { s, ox, oy };
    fillRef.current = false;
    drawRef.current();
  };

  const edgeLabel: Record<Edge, string> = { left: "ซ้าย", top: "บน", right: "ขวา", bottom: "ล่าง" };
  const edgeValue = edge === "left" ? left : edge === "right" ? right : edge === "top" ? top : bottom;
  const resetCrop = () => {
    const i = initRef.current;
    if (!i) return;
    setLeft(i.l); setRight(i.r); setTop(i.t); setBottom(i.b);
  };
  const save = async () => {
    const n = natRef.current;
    if (!n || busy) return;
    setBusy(true);
    try { await p.onSave(left / n.w, (right - left) / n.w, top / n.h, (bottom - top) / n.h); p.onClose(); } finally { setBusy(false); }
  };

  return (
    <Dialog open onClose={p.onClose} kind="work" width={boxSize?.w ?? p.width ?? 1600} height={boxSize ? `${boxSize.h}px` : (p.height ?? "calc(100vh - 48px)")} title={`ครอปละเอียด · ${p.code}`} actions={
      <>
        <span className="small pxc-hintbar" style={{ marginRight: "auto", color: "var(--txt2)" }}>ลากขอบปรับ · ลากในกรอบย้ายกรอบ · ลากนอกกรอบหรือ Space/คลิกขวาลากเลื่อนภาพ · ล้อเมาส์ซูม · ลูกศรขยับ 1 จุด Shift 5</span>
        <div className="pxc-acts">
          <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} onClick={() => { if (!busy) p.onClose(); }}><IcClose size={14} />ยกเลิก</button>
          <button type="button" className={"btn " + (busy || !nat ? "btn-wait" : "btn-main")} aria-disabled={busy || !nat || undefined} title={!nat ? "กำลังเปิดรูป" : undefined} onClick={() => void save()} data-pxc-save>
            <IbSave size={14} />{busy ? "กำลังบันทึก…" : "บันทึก ยืนยัน และจับคู่"}
          </button>
        </div>
      </>
    }>
      {!nat ? <div className="small">กำลังเปิดรูป…</div> : (
        <div className="pxc" data-pxc>
          <div className="pxc-main">
            <div className="pxc-viewer" ref={viewerRef}>
              <canvas ref={canvasRef} data-pxc-canvas
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp} onContextMenu={(e) => e.preventDefault()} onPointerLeave={() => { mouseRef.current = null; paintHud(); }} />
            </div>
            <div className="pxc-hud"><span ref={hudRef} data-pxc-hud /></div>
          </div>
          <aside className="pxc-side">
            <div className="pxc-card">
              <div className="pxc-lab">มุมมองภาพ</div>
              <div className="pxc-zrow">
                <button type="button" className="btn btn-sm btn-ghost" title="ซูมออก" data-pxc-zoom="out" onClick={() => { const vw = viewerRef.current; if (vw) zoomAt(vw.clientWidth / 2, vw.clientHeight / 2, 1 / 1.5); }}><IbZoomOut size={15} /></button>
                <button type="button" className="btn btn-sm btn-ghost" title="ซูมเข้า" data-pxc-zoom="in" onClick={() => { const vw = viewerRef.current; if (vw) zoomAt(vw.clientWidth / 2, vw.clientHeight / 2, 1.5); }}><IbZoomIn size={15} /></button>
                <button type="button" className="btn btn-sm btn-ghost" title="ขยายภาพให้เต็มพื้นที่" data-pxc-zoom="fill" onClick={fillView}><IcExpand size={14} />เต็ม</button>
                <button type="button" className="btn btn-sm btn-ghost" title="เลื่อนไปขอบที่เลือก (ไม่เปลี่ยนระดับซูม)" data-pxc-zoom="edge" onClick={focusEdge}><IbZoomIn size={14} />ไปขอบ</button>
              </div>
            </div>
            <div className="pxc-card">
              <div className="pxc-lab">ขอบที่เลือก <b>{edgeLabel[edge]}</b></div>
              <div className="pxc-edgebtns">
                {(["left", "top", "right", "bottom"] as Edge[]).map((k) => (
                  <button key={k} type="button" className={"btn btn-sm " + (edge === k ? "btn-main" : "btn-ghost")} onClick={() => setEdge(k)} data-pxc-edge={k}>
                    {k === "left" ? <IbJumpStart size={13} /> : k === "top" ? <IcToTop size={13} /> : k === "right" ? <IbJumpEnd size={13} /> : <IcToBottom size={13} />}{edgeLabel[k]}
                  </button>
                ))}
              </div>
              <div className="pxc-val" data-pxc-val>{edgeValue}</div>
              <div className="pxc-nudges">
                {NUDGE.map((n) => <button key={n} type="button" className="btn btn-sm btn-ghost" onClick={() => adjust(edge, n)} data-pxc-nudge={n}>{n > 0 ? `+${n}` : n}</button>)}
              </div>
              <div className="pxc-actions">
                <button type="button" className="btn btn-sm btn-ghost" title="ขอบขวาชิดสุด" onClick={() => setRight(nat.w)}><IbNext size={14} />ชิดขวา</button>
                <button type="button" className="btn btn-sm btn-ghost" title="สูงเต็มภาพ" onClick={() => { setTop(0); setBottom(nat.h); }}><IbSnapEnd size={14} />เต็มสูง</button>
                <button type="button" className="btn btn-sm btn-ghost" title="กว้างตามสัดส่วนปกดีวีดี" onClick={() => setLeft(Math.max(0, right - Math.round((bottom - top) * FRONT_RATIO)))}><IbCrop size={14} />สัดส่วนปก</button>
              </div>
            </div>
            <div className="pxc-card pxc-prevcard">
              <div className="pxc-lab" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                ตัวอย่างภาพที่จะได้
                <button type="button" className="btn btn-sm btn-ghost pxc-resetbtn" onClick={resetCrop} title="คืนกรอบครอปกลับเป็นค่าเดิม"><IbBack size={14} />คืนกรอบเดิม</button>
              </div>
              <div className="pxc-prev"><canvas ref={prevRef} data-pxc-prev /></div>
              <div className="small pxc-stat" data-pxc-stat>กว้าง {right - left} × สูง {bottom - top} จุด · สัดส่วน {((right - left) / Math.max(1, bottom - top)).toFixed(3)} (ปกดีวีดีราว {FRONT_RATIO})</div>
            </div>
          </aside>
        </div>
      )}
    </Dialog>
  );
}
