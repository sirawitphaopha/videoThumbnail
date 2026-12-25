/* วาดเส้นความดัง ซูม และลาก ของหน้าความดัง (แยกจาก LoudView.tsx BUGS ข้อ 1194) */
import { useState } from "react";
import type { GOverview } from "../../../lib/api";
import { minus, Theme } from "../common";
import { axisY, useGrab, useVRange, vWindow } from "../lanes/vrange";
import { Mark } from "../lanes/Marks";
import { type ExportDraw, useCanvas, useCanvasExport } from "../canvas";

export type CommonProps = {
  scroller?: (left: number, right: number) => React.ReactNode;
  save: () => void;
  exportRef: React.RefObject<ExportDraw>;
  plotRef: React.RefObject<HTMLDivElement | null>;
};
export type LoudProps = CommonProps & {
  head?: React.ReactNode;
  onPan: (c: number) => void;
  onBusy: (on: boolean) => void;
  resetN: number;
  ov: GOverview;
  th: Theme;
  t0: number;
  t1: number;
  names: string[];
  marks: Mark[];
  zoomBox: React.ReactNode;
  at: number;
  live: boolean;
  setHover: (t: number | null) => void;
  showTable: boolean;
  setShowTable: (b: boolean) => void;
};
/** วาดเส้นความดัง ซูมแนวตั้ง และลาก */
export function useLoud(pg: LoudProps) {
  const { ov, resetN, t0, t1, th, exportRef, onPan, onBusy } = pg;
  const X0 = 44;
  const pick = (t: number) => {
    const c = Math.max(0, Math.min(ov.cols - 1, Math.floor((t / ov.duration) * ov.cols)));
    return ov.loud[c];
  };
  const vr = useVRange(resetN);
  const ref = useCanvas(
    (g, w, h) => {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      const pad = 12,
        { lo, hi, step } = vWindow(-60, 0, vr),
        Y = (v: number) => pad + ((hi - v) / (hi - lo)) * (h - pad * 2),
        N = w - X0 - 4;
      axisY(g, X0, w, h, pad, lo, hi, step, "LUFS");
      // ซูมแล้วเส้นที่เกินช่วงตัดทิ้งตรงขอบ ไม่แบนติดขอบ
      g.save();
      g.beginPath();
      g.rect(X0, pad, N, h - pad * 2);
      g.clip();
      const pts: number[] = [];
      for (let x = 0; x < N; x++) {
        const a = t0 + ((t1 - t0) * x) / N,
          b = t0 + ((t1 - t0) * (x + 1)) / N;
        let e = 0,
          n = 0;
        for (
          let c = Math.floor((a / ov.duration) * ov.cols);
          c <= Math.floor((b / ov.duration) * ov.cols) && c < ov.cols;
          c++
        ) {
          if (c < 0) continue;
          e += Math.pow(10, ov.loud[c] / 10);
          n++;
        }
        pts.push(n ? 10 * Math.log10(e / n) : -70);
      }
      g.fillStyle = th.peak;
      g.globalAlpha = 0.35;
      g.beginPath();
      g.moveTo(X0, Y(lo));
      pts.forEach((v, x) => g.lineTo(X0 + x, Y(v)));
      g.lineTo(X0 + N, Y(lo));
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = th.rms;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      pts.forEach((v, x) => (x ? g.lineTo(X0 + x, Y(v)) : g.moveTo(X0, Y(v))));
      g.stroke();
      g.fillStyle = "#8a6474";
      g.fillRect(X0, Math.round(Y(-23)), N, 1);
      g.font = "600 11.5px Sarabun, sans-serif";
      g.textAlign = "right";
      g.textBaseline = "bottom";
      g.fillStyle = "#6b4a58";
      g.fillText("อ้างอิง −23 LUFS", X0 + N - 4, Y(-23) - 3);
      g.restore();
    },
    [ov, th, t0, t1, vr.z, vr.b],
  );
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useCanvasExport(exportRef, ref);
  const f1 = (v: number | null) => (v == null ? "—" : minus(v.toFixed(1)));
  const sil = ov.silences.length;
  const grab = useGrab({
    canX: t1 - t0 < ov.duration - 0.01,
    canY: vr.z > 1,
    span: t1 - t0,
    center: (t0 + t1) / 2,
    z: vr.z,
    b: vr.b,
    left: X0,
    right: 4,
    top: 12,
    bottom: 12,
    onX: onPan,
    onY: (b) => vr.setB(vr.clampB(b, vr.z)),
    onBusy,
  });
  return { X0, pick, vr, ref, box, setBox, f1, sil, grab };
}
export type LoudPg = LoudProps & ReturnType<typeof useLoud>;
