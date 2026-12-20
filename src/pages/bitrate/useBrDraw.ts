/* วาดกราฟหลักกับแถบภาพรวมทั้งไฟล์ลงแคนวาส
   แยกจาก BitratePage.tsx (คอมโพเนนต์ BitrateModern) ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 3) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useRef } from "react";
import type { C2 } from "./brCtx";
import { inks, paintAxes, paintBars, paintLevels, paintMarks } from "./brPaint";
import { paintOverview } from "./brPaintOverview";

export function useBrDraw(c: C2) {
  const { L, R, S, T, bars, box, ceil, custom, cvRef, ovRef, pal, ph, pw, setZoom, span, toneVer, total, zoom } = c;
  // ---------- วาดกราฟหลัก ----------
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    const g = cv.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, box.w, box.h);
    if (!S.n) return; // ยังไม่มีข้อมูลหรืออ่านไม่ได้ ไม่วาดแกนเปล่า ข้อความบอกเหตุอยู่กลางกรอบแทน
    const ink = inks();
    paintAxes(g, c, ink);
    if (!bars.length) return;
    g.save();
    g.beginPath();
    g.rect(L, T, pw, ph);
    g.clip();
    paintBars(g, c, ink);
    paintLevels(g, c, ink);
    paintMarks(g, c, ink);
    g.restore();
  });

  // ---------- ภาพรวมทั้งไฟล์ ----------
  const ovH = 44;
  useEffect(() => {
    if (ovRef.current) paintOverview(ovRef.current, c, ovH);
    // วาดใหม่เฉพาะตอนข้อมูล ขนาด หรือสีเปลี่ยน · เดิมวาดทุกครั้งที่ขยับเมาส์ วนทุกตัวอย่างทั้งไฟล์ (AUDIT ข้อ 119)
  }, [S, box.w, ceil, total, pal, custom, toneVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const ovDrag = useRef(false);
  const ovMove = (clientX: number, el: HTMLElement) => {
    const rc = el.getBoundingClientRect();
    const ow = rc.width - L - R;
    const t = Math.max(0, Math.min(total, ((clientX - rc.left - L) / ow) * total));
    if (!zoom.length) return;
    const a = Math.max(0, Math.min(total - span, t - span / 2));
    setZoom((z) => [...z.slice(0, -1), [a, a + span]]);
  };
  const ovDown = (e: React.MouseEvent<HTMLElement>) => {
    ovDrag.current = true;
    ovMove(e.clientX, e.currentTarget);
  };
  const ovDragMove = (e: React.MouseEvent<HTMLElement>) => {
    if (ovDrag.current && e.buttons & 1) ovMove(e.clientX, e.currentTarget);
  };
  const ovUp = () => {
    ovDrag.current = false;
  };
  return { ovH, ovDown, ovDragMove, ovUp };
}
