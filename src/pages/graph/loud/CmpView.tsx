/* มุมมองซ้อนเทียบช่องของหน้ากราฟเสียง (แยกจาก LoudView.tsx BUGS ข้อ 1194) */
import { useState } from "react";
import type { CommonProps } from "./useLoud";
import { sample, Src } from "../draw";
import { SaveBtn } from "../saveImg";
import { useCanvas, useCanvasExport } from "../canvas";
import { axisY, useGrab, useVRange, VBar, vWindow } from "../lanes/vrange";
import { Crosshair, Mark, Marks } from "../lanes/Marks";
import { CMP, dbTxt, label, RangeTime, tfmt } from "../common";
import { PlayHead } from "../playBar";
import { FZoom } from "../zoom";
import { IbPlay } from "../../../components/icons";
import { FixedTime } from "../../../components/ui";

/* ---------- ซ้อนเทียบ ---------- */
export function CmpView({
  head,
  onPan,
  onBusy,
  resetN,
  scroller,
  dur,
  src,
  names,
  cc,
  t0,
  t1,
  marks,
  zoomBox,
  at,
  live,
  setHover,
  play,
  save,
  exportRef,
  plotRef,
}: CommonProps & {
  head?: React.ReactNode;
  onPan: (c: number) => void;
  onBusy: (on: boolean) => void;
  resetN: number;
  dur: number;
  src: Src;
  names: string[];
  cc: string[];
  t0: number;
  t1: number;
  marks: Mark[];
  zoomBox: React.ReactNode;
  at: number;
  live: boolean;
  setHover: (t: number | null) => void;
  play: () => void;
}) {
  // ที่ว่างป้ายชื่อเส้นทางขวา พอสำหรับคำที่ยาวสุด "ซ้ายหน้า" (60 ตัดตัวสุดท้าย เจอตอนเทส 7 พ.ย. 2569)
  const X0 = 44,
    RW = 80;
  const vr = useVRange(resetN);
  const ref = useCanvas(
    (g, w, h) => {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      const pad = 12,
        { lo, hi, step } = vWindow(-48, 0, vr),
        N = w - X0 - RW,
        Y = (v: number) => pad + ((hi - v) / (hi - lo)) * (h - pad * 2);
      axisY(g, X0, w - RW, h, pad, lo, hi, step, "dB");
      g.save();
      g.beginPath();
      g.rect(X0, pad, N, h - pad * 2);
      g.clip();
      const ends: [string, number][] = [];
      for (const c of cc) {
        const d = sample(src, names.indexOf(c), t0, t1, N),
          win = Math.max(1, Math.round((N * 3) / (t1 - t0 || 1) / 2));
        g.strokeStyle = CMP[c];
        g.lineWidth = 2;
        g.lineJoin = "round";
        g.beginPath();
        let last = -48;
        for (let x = 0; x < N; x++) {
          let s = 0,
            n = 0;
          for (let k = -win; k <= win; k++) {
            const j = x + k;
            if (j < 0 || j >= N) continue;
            s += d.rm[j] ** 2;
            n++;
          }
          const v = d.rm[x] <= 0.0001 ? -48 : 20 * Math.log10(Math.sqrt(s / n));
          last = v;
          if (x) g.lineTo(X0 + x, Y(v));
          else g.moveTo(X0, Y(v));
        }
        g.stroke();
        ends.push([c, Math.max(pad, Math.min(h - pad, Y(last)))]);
      }
      g.restore();
      // ป้ายห่างกันอย่างน้อย 15 · ดันลงจนชนขอบล่าง แล้วดันทั้งกลุ่มกลับขึ้น ป้ายไม่หลุดกรอบ (ช่องที่เงียบทั้งคู่เส้นทับกันที่ล่างสุด)
      ends.sort((a, b) => a[1] - b[1]);
      for (let i = 1; i < ends.length; i++) if (ends[i][1] - ends[i - 1][1] < 15) ends[i][1] = ends[i - 1][1] + 15;
      for (let i = ends.length - 1; i >= 0; i--) {
        const lim = h - 8 - (ends.length - 1 - i) * 15;
        if (ends[i][1] > lim) ends[i][1] = lim;
      }
      g.font = "600 12px Sarabun, sans-serif";
      g.textAlign = "left";
      g.textBaseline = "middle";
      for (const [c, y] of ends) {
        g.fillStyle = CMP[c];
        g.fillRect(X0 + N + 6, Math.round(y), 12, 2);
        g.fillStyle = "#4a2b38";
        g.fillText(label(names, c).th.split(" ")[0], X0 + N + 22, y);
      }
    },
    [src, t0, t1, cc, vr.z, vr.b],
  );
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useCanvasExport(exportRef, ref);
  const grab = useGrab({
    canX: t1 - t0 < dur - 0.01,
    canY: vr.z > 1,
    span: t1 - t0,
    center: (t0 + t1) / 2,
    z: vr.z,
    b: vr.b,
    left: X0,
    right: RW,
    top: 12,
    bottom: 12,
    onX: onPan,
    onY: (b) => vr.setB(vr.clampB(b, vr.z)),
    onBusy,
  });
  const val = (c: string) => {
    const e = src.env[names.indexOf(c)],
      k = Math.max(0, Math.min(src.cols - 1, Math.floor(((at - src.t0) / (src.t1 - src.t0 || 1)) * src.cols)));
    return e[k * 3 + 2];
  };
  return (
    <div className="plot" data-plot ref={plotRef as React.RefObject<HTMLDivElement>}>
      <div className="plothead">
        <span>
          <b>ความดัง</b>{" "}
          <span className="prange">
            ช่วง <RangeTime t0={t0} t1={t1} dur={dur} />
          </span>
        </span>
        {head}
        {zoomBox}
      </div>
      <div style={{ flex: "1 0 250px", display: "flex", gap: 8, minHeight: 0 }}>
        <div
          className={grab.cls}
          style={{ position: "relative", flex: 1, minWidth: 0 }}
          ref={setBox}
          onWheel={vr.wheel}
          {...grab.props}
          onPointerMove={(e) => {
            if (grab.move(e)) return;
            const r = e.currentTarget.getBoundingClientRect(),
              W = r.width - X0 - RW,
              x = e.clientX - r.left - X0;
            if (x >= 0 && x <= W) setHover(t0 + (x / W) * (t1 - t0));
          }}
          onPointerLeave={() => setHover(null)}
          data-cmpbox
        >
          <canvas className="cv fillcv" ref={ref} />
          <Marks marks={marks} t0={t0} t1={t1} left={X0} right={RW} inline />
          <PlayHead t0={t0} t1={t1} left={X0} right={RW} />
          {live && (
            <Crosshair
              box={box}
              left={X0}
              right={RW}
              t0={t0}
              t1={t1}
              at={at}
              rows={cc.map((c) => ({
                v: dbTxt(val(c)) + " dB",
                k: `${label(names, c).code} ${label(names, c).th}`,
                color: CMP[c],
              }))}
            />
          )}
          <VBar v={vr} right={RW + 2} />
        </div>
        <FZoom value={vr.z} onChange={vr.setZ} />
      </div>
      {scroller?.(X0, RW + 30)}
      <div className="agfoot">
        <div className="lg">
          {cc.map((c) => (
            <span key={c}>
              <span className="ln" style={{ background: CMP[c] }} />
              {label(names, c).code} {label(names, c).th}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={play}>
            <IbPlay size={15} />
            <span>
              เปิดเล่นที่ <FixedTime t={tfmt(at)} longest={tfmt(dur)} />
            </span>
          </button>
          <SaveBtn onClick={save} />
        </div>
      </div>
    </div>
  );
}
