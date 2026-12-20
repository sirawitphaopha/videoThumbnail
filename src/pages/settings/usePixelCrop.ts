/* ตัวครอประดับจุดภาพ เปิดรูป จำกรอบ ซูม วาดใหม่ · เมาส์กับแป้นพิมพ์อยู่ usePixelInput.ts (BUGS ข้อ 741)
   ใช้สองที่ หน้าครอปละเอียด (AdultCropEditor) กับหน้าต่างตั้งค่าปก (CoverSetup) */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  drawResult,
  drawStage,
  edgeView,
  frameOf,
  homeView,
  nudge,
  partOf,
  sameFrame,
  zoomView,
  type Edge,
  type Frame,
  type Part,
  type Size,
  type View,
} from "./pixelStage";
import { turned, type Pic, type Turn } from "./pixelTurn";

type Opt = {
  src: string;
  start: Part;
  /** หมุน พลิก เอียง ที่ตั้งไว้แล้ว แสดงรูปตามนั้น กรอบนับบนรูปที่หมุนแล้ว (BUGS ข้อ 682.4) */
  turn?: Turn;
  /** cover ภาพเต็มพื้นที่ · contain เห็นทั้งภาพ · auto รูปแนวนอน cover รูปแนวตั้ง contain */
  fit: "cover" | "contain" | "auto";
  /** กรอบหยุดขยับแล้ว ไว้ให้หน้าที่เก็บเองทุกครั้งที่ขยับ */
  onSettle?: (p: Required<Part>) => void;
};
const ZERO: Frame = { left: 0, right: 0, top: 0, bottom: 0 };

export function usePixelCrop({ src, start, turn, fit, onSettle }: Opt) {
  const key = [src, turn?.rotate ?? 0, turn?.flip ?? false, turn?.tilt ?? 0].join("|");
  const startKey = [start.x, start.w, start.y ?? 0, start.h ?? 1].join("|");
  const [loaded, setLoaded] = useState<{ key: string; nat: Size; pic: Pic } | null>(null);
  const [frame, setFrame] = useState<Frame>(ZERO);
  const [first, setFirst] = useState<Frame>(ZERO);
  const [edge, setEdge] = useState<Edge>("left");
  const [marks, setMarks] = useState<number[]>([]);
  const nat = loaded?.key === key ? loaded.nat : null;
  const pic = loaded?.key === key ? loaded.pic : null;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const prevRef = useRef<HTMLCanvasElement | null>(null);
  const hudRef = useRef<HTMLSpanElement | null>(null);
  const viewRef = useRef<View>({ s: 1, ox: 0, oy: 0 });
  const homeRef = useRef(true);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);

  // เปิดรูปใหม่ หรือหมุนพลิกเอียงเปลี่ยน
  const startRef = useRef(start);
  const turnRef = useRef(turn);
  useEffect(() => {
    startRef.current = start;
    turnRef.current = turn;
  });
  useEffect(() => {
    let live = true;
    const im = new Image();
    im.onload = () => {
      if (!live) return;
      const t = turned(im, turnRef.current),
        n = { w: t.w, h: t.h },
        f = frameOf(n, startRef.current);
      homeRef.current = true;
      setLoaded({ key, nat: n, pic: t.img });
      setFrame(f);
      setFirst(f);
    };
    im.src = src;
    return () => {
      live = false;
    };
  }, [src, key]);
  // กรอบถูกเปลี่ยนจากที่อื่น เช่นหน้าต่างหมุนพลิกเอียง · ค่าที่หน้านี้เพิ่งส่งไปเองไม่ดึงกลับมาทับที่กำลังลาก
  const [sent, setSent] = useState<Frame | null>(null);
  const [seen, setSeen] = useState(startKey);
  if (seen !== startKey) {
    setSeen(startKey);
    if (nat) {
      const f = frameOf(nat, start);
      if (!sent || !sameFrame(f, sent)) setFrame(f);
    }
  }

  const paintHud = useCallback(() => {
    const el = hudRef.current,
      m = mouseRef.current,
      s = viewRef.current.s;
    if (!el) return;
    const at =
      m && nat && m.x >= 0 && m.x < nat.w && m.y >= 0 && m.y < nat.h
        ? `  x ${Math.floor(m.x)}  y ${Math.floor(m.y)}`
        : "";
    el.textContent = `ซูม ${s.toFixed(s < 2 ? 2 : 1)} เท่า${at}`;
  }, [nat]);
  const redraw = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv || !pic || !nat) return;
    drawStage(cv, pic, nat, frame, edge, viewRef.current, marks);
    paintHud();
  }, [pic, nat, frame, edge, marks, paintHud]);
  const box = () => ({ w: viewerRef.current?.clientWidth ?? 0, h: viewerRef.current?.clientHeight ?? 0 });
  /** ภาพกลับไปพอดีพื้นที่ ขยายหน้าต่างแล้วพอดีตาม จนกว่าจะซูมหรือเลื่อนเอง */
  const fillView = useCallback(() => {
    const b = box();
    if (!nat || b.w <= 0 || b.h <= 0) return;
    viewRef.current = homeView(b, nat, frame, fit === "auto" ? (nat.w >= nat.h ? "cover" : "contain") : fit);
    homeRef.current = true;
    redraw();
  }, [nat, frame, fit, redraw]);
  const setView = (v: View) => {
    viewRef.current = v;
    homeRef.current = false;
    redraw();
  };

  const latest = useRef({ redraw, fillView });
  useEffect(() => {
    latest.current = { redraw, fillView };
  });
  // ผืนวาดคมเท่าจอ ขนาดตามพื้นที่
  useEffect(() => {
    const vw = viewerRef.current,
      cv = canvasRef.current;
    if (!vw || !cv || !nat) return;
    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      if (vw.clientWidth <= 0 || vw.clientHeight <= 0) return;
      cv.width = Math.round(vw.clientWidth * dpr);
      cv.height = Math.round(vw.clientHeight * dpr);
      if (homeRef.current) latest.current.fillView();
      else latest.current.redraw();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(vw);
    return () => ro.disconnect();
  }, [nat, pic]);
  useEffect(redraw, [redraw]);
  useEffect(() => {
    if (prevRef.current && pic) drawResult(prevRef.current, pic, frame);
  }, [pic, frame]);

  // เก็บให้เองหลังหยุดขยับครู่หนึ่ง
  const settleRef = useRef(onSettle);
  useEffect(() => {
    settleRef.current = onSettle;
  });
  useEffect(() => {
    if (!nat || !settleRef.current || sameFrame(frame, frameOf(nat, startRef.current))) return;
    const t = setTimeout(() => {
      setSent(frame);
      settleRef.current?.(partOf(nat, frame));
    }, 450);
    return () => clearTimeout(t);
  }, [nat, frame]);

  return {
    nat,
    frame,
    setFrame,
    edge,
    setEdge,
    /** เส้นขอบสันที่ตัวช่วยเจอ */ setMarks,
    canvasRef,
    viewerRef,
    prevRef,
    hudRef,
    viewRef,
    mouseRef,
    paintHud,
    setView,
    fillView,
    part: nat ? partOf(nat, frame) : null,
    adjust: (e: Edge, d: number) => {
      if (nat) setFrame((f) => nudge(f, e, d, nat));
    },
    resetCrop: () => setFrame(first),
    focusEdge: () => setView(edgeView(box(), viewRef.current, frame, edge)),
    zoomBy: (k: number) => setView(zoomView(viewRef.current, box().w / 2, box().h / 2, k)),
  };
}
export type PixelCrop = ReturnType<typeof usePixelCrop>;
