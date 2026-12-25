/* วาดกราฟแบบ Bitrate Viewer ลงผ้าใบ (แยกจาก useBvPlot.ts BUGS ข้อ 1194) */
import { useEffect } from "react";
import type { V2 } from "./bvCtx";
import { C, niceUp } from "./classicParts";

/** วาดกราฟแบบ Bitrate Viewer ลงผ้าใบ */
export function useBvDraw(pg: V2) {
  const {
    cvRef,
    box,
    yOf,
    path,
    auto,
    top,
    maxV,
    grad,
    bars,
    xOf,
    gaps,
    S,
    marks,
    stats,
    z0,
    z1,
    topBand,
    cur,
    showCur,
  } = pg;
  // ---------- วาด ----------
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    const g = cv.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = C.plot;
    g.fillRect(0, 0, box.w, box.h);
    const W = box.w,
      H = box.h;
    const hline = (v: number, color: string) => {
      const y = Math.round(yOf(v)) + 0.5;
      if (y < 0 || y > H) return;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    };
    if (path) {
      // เส้นประแบ่งระดับ ทุกหนึ่งในสิบของค่าสูงสุด
      g.strokeStyle = C.grid;
      g.lineWidth = 1;
      g.setLineDash([2, 3]);
      const stepV = auto ? niceUp(top / 10) : maxV / 10;
      for (let k = 1; k * stepV < top; k++) {
        const v = k * stepV;
        if (!auto && (k === 5 || k === 10)) continue;
        const y = Math.round(yOf(v)) + 0.5;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
      }
      g.setLineDash([]);
      const ym = yOf(maxV);
      const purple = grad ? g.createLinearGradient(0, H, 0, ym) : null;
      purple?.addColorStop(0, C.purpleLo);
      purple?.addColorStop(1, C.purpleHi);
      const pink = grad ? g.createLinearGradient(0, H, 0, ym) : null;
      pink?.addColorStop(0, C.pinkLo);
      pink?.addColorStop(1, C.pinkHi);
      for (const b of bars) {
        const x0 = Math.floor(xOf(b.t0)),
          x1 = Math.max(x0 + 1, Math.floor(xOf(b.t1)));
        // แท่งกว้างตั้งแต่ 3 จุดเว้นช่องขวา 1 จุดเป็นสีพื้นกราฟ แต่ละช่วงแยกกัน · แคบกว่านั้นติดกันเหมือนเดิม หลักเดียวกับแบบชั้นหนัง (BUGS ข้อ 43 44)
        const w = x1 - x0 - (gaps && x1 - x0 >= 3 ? 1 : 0);
        const yv = yOf(b.v),
          ya = yOf(Math.min(b.v, b.avg));
        g.fillStyle = purple ?? C.purpleLo;
        g.fillRect(x0, ya, w, H - ya);
        if (b.v > b.avg) {
          const yTop = Math.max(yv, Math.min(ya, ym));
          g.fillStyle = pink ?? C.pinkLo;
          g.fillRect(x0, yTop, w, ya - yTop);
        }
        if (b.v > maxV) {
          g.fillStyle = C.over;
          g.fillRect(x0, yv, w, Math.min(ym, ya) - yv);
        }
      }
      // ค่าเฉลี่ยสะสม
      if (bars.length) {
        g.strokeStyle = C.avg;
        g.lineWidth = 1;
        g.beginPath();
        bars.forEach((b, i) => {
          const x = xOf((b.t0 + b.t1) / 2),
            y = yOf(b.avg);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        });
        g.stroke();
      }
      // เส้นกลาง เส้นสูงสุดที่ตั้ง · เส้นที่เปิดด้วยคลิกพร้อมปุ่ม
      hline(maxV / 2, C.mid);
      hline(maxV, C.red);
      if (S.n && marks.avg) hline(stats.avg, C.lineAvg);
      if (S.n && marks.max) hline(stats.peak, C.lineMax);
      if (S.n && marks.min) hline(stats.min, C.lineMin);
      // คีย์เฟรมเป็นขีดเล็กที่แกนล่าง เฉพาะตอนเห็นไม่เกิน 150 ขีด
      const ks = S.keys.filter((k) => k >= z0 && k <= z1);
      if (ks.length <= 150) {
        g.strokeStyle = C.key;
        for (const k of ks) {
          const x = Math.round(xOf(k)) + 0.5;
          g.beginPath();
          g.moveTo(x, H);
          g.lineTo(x, H - 6);
          g.stroke();
        }
      }
      // ขีดตำแหน่งจุดสูงสุด สีแดง จุดต่ำสุด สีดำ
      const tick = (i: number, color: string) => {
        if (i < 0) return;
        const t = (S.t0[i] + S.t1[i]) / 2;
        if (t < z0 || t > z1) return;
        const x = Math.round(xOf(t));
        g.fillStyle = color;
        g.fillRect(x - 1, H - 10, 3, 10);
      };
      tick(stats.pAt, C.red);
      tick(stats.mAt, C.mid);
      // ขีดทุก 5% ตอนเมาส์อยู่แถบบน · ทุก 25% ยาวกว่า
      if (topBand) {
        g.strokeStyle = C.mid;
        for (let p = 5; p < 100; p += 5) {
          const x = Math.round((W * p) / 100) + 0.5;
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, p % 25 ? 5 : 10);
          g.stroke();
        }
      }
      // เคอร์เซอร์
      if (cur != null && showCur && cur >= z0 && cur <= z1) {
        const x = Math.round(xOf(cur)) + 0.5;
        g.strokeStyle = C.cursor;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, H);
        g.stroke();
      }
    }
    g.strokeStyle = C.frame;
    g.strokeRect(0.5, 0.5, W - 1, H - 1);
  });
}
