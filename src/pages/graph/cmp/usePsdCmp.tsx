/* วาดความถี่เฉลี่ยของหลายไฟล์ กับปุ่มซูม (แยกจาก PsdCmp.tsx BUGS ข้อ 1194) */
import { ZoomIn as LuZoomIn, ZoomOut as LuZoomOut } from "lucide-react";
import type { GPsd } from "../../../lib/api";
import { Grab, VRange, vWindow } from "../lanes/vrange";
import { useRise } from "../lanes/Speakers";
import { PSD_HZ_MAX } from "../psdShared";
import { HZoom, PSD_HZ_UNIT } from "../zoom";
import { useCanvas } from "../canvas";
import { minus } from "../common";
import { FILE_C } from "../compareParts";
import { IcRefresh, Swap } from "../../../components/icons";

export type PsdCmpProps = {
  list: GPsd[];
  maxNyq: number;
  f: number | null;
  setF: (f: number | null) => void;
  vr: VRange;
  hr: VRange;
  grab: Grab;
  onReset: () => void;
};
/** แกน เส้นของแต่ละไฟล์ และการวาดกราฟ */
export function usePsdCmp(pg: PsdCmpProps) {
  const { maxNyq, list, vr, hr, f } = pg;
  const L = 52,
    R = 18,
    T = 14,
    Bm = 30;
  const at = (p: GPsd, fr: number) => {
    const d = p.db[0],
      x = (fr * p.size) / p.rate,
      i = Math.floor(x);
    if (i < 0 || i + 1 >= d.length) return -140;
    return d[i] + (d[i + 1] - d[i]) * (x - i);
  };
  const fmax = Math.max(20.5, maxNyq);
  const topAll = Math.ceil(Math.max(...list.flatMap((p) => p.db[0].slice(2))) / 6) * 6;
  const { lo: bot, hi: top } = vWindow(topAll - 96, topAll, vr);
  const rise = useRise(list);
  const hrSpan = PSD_HZ_MAX * PSD_HZ_UNIT,
    setHz = (k: number) => hr.setZ(Math.max(1, Math.min(PSD_HZ_MAX, k)));
  const ref = useCanvas(
    (g, w, h) => {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      const PW = w - L - R,
        PH = h - T - Bm;
      const X = (fr: number) =>
        L + ((Math.log10(Math.max(fr, 20)) - Math.log10(20)) / (Math.log10(fmax) - Math.log10(20)) - hr.b) * hr.z * PW;
      const Y = (v: number) => T + ((top - v) / (top - bot)) * PH;
      g.font = "11px Sarabun, sans-serif";
      g.textAlign = "right";
      g.textBaseline = "middle";
      const yStep = vr.z === 1 ? 12 : ([1, 2, 3, 6].find((k) => (PH * k) / (top - bot) >= 18) ?? 12);
      for (let v = Math.floor(top / yStep) * yStep; v >= bot - 0.01; v -= yStep) {
        g.fillStyle = "#f3e2e9";
        g.fillRect(L, Math.round(Y(v)), PW, 1);
        g.fillStyle = "#a88595";
        g.fillText(minus(String(v)) + (v === top ? " dB" : ""), L - 5, Y(v));
      }
      g.textAlign = "center";
      g.textBaseline = "top";
      const marks =
        hr.z < 2
          ? [1, 2, 5]
          : hr.z < 6
            ? [1, 2, 3, 4, 5, 6, 7, 8, 9]
            : [1, 1.2, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9];
      const labels: number[] = [20];
      for (let dec10 = 10; dec10 <= fmax; dec10 *= 10)
        for (const m of marks) {
          const fr = Math.round(m * dec10);
          if (fr > 20 && fr <= fmax) labels.push(fr);
        }
      let lastX = -99;
      for (const fr of labels) {
        const x = X(fr);
        if (x < L - 1 || x > L + PW + 1) continue;
        g.fillStyle = "#f3e2e9";
        g.fillRect(Math.round(x), T, 1, PH);
        const txt = fr >= 1000 ? `${fr / 1000}k` : String(fr),
          tw = g.measureText(txt).width;
        if (x - tw / 2 < lastX + 8) continue;
        g.fillStyle = "#a88595";
        g.fillText(txt, x, T + PH + 6);
        lastX = x + tw / 2;
      }
      g.save();
      g.beginPath();
      g.rect(L, T, PW, PH);
      g.clip();
      g.translate(0, (T + PH) * (1 - rise));
      g.scale(1, rise);
      for (let li = 0; li < list.length; li++) {
        const p = list[li];
        g.strokeStyle = FILE_C[li];
        g.lineWidth = 2;
        g.lineJoin = "round";
        g.beginPath();
        let first = true;
        for (let x = 0; x <= PW; x++) {
          const fr = 20 * Math.pow(fmax / 20, hr.b + x / PW / hr.z);
          if (fr > p.rate / 2) break;
          const v = at(p, fr);
          const y = Y(v);
          if (first) {
            g.moveTo(L + x, y);
            first = false;
          } else g.lineTo(L + x, y);
        }
        g.stroke();
      }
      g.restore();
      if (f != null && X(f) >= L && X(f) <= L + PW) {
        g.fillStyle = "rgba(74,43,56,.5)";
        g.fillRect(Math.round(X(f)), T, 1, PH);
      }
    },
    [list, maxNyq, f, rise, vr.z, vr.b, hr.z, hr.b],
  );
  return { L, R, T, Bm, at, fmax, hrSpan, setHz, ref };
}
export type PsdCmpPg = PsdCmpProps & ReturnType<typeof usePsdCmp>;

/** ปุ่มซูมแกนความถี่กับรีเซ็ต */
export function PsdCmpZoom({ pg }: { pg: PsdCmpPg }) {
  const { setHz, hr, hrSpan, onReset } = pg;
  return (
    <span className="zbtns" style={{ order: 9, marginLeft: "auto" }} data-cmppsdhzoom>
      <button
        type="button"
        className="zb"
        onClick={() => setHz(hr.z / 2)}
        disabled={hr.z <= 1}
        aria-label="ซูมแกนความถี่ออก"
        title="ซูมออก (Ctrl หมุนล้อเมาส์ลง)"
      >
        <Swap
          L={LuZoomOut}
          c={
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.8-4.8M7.5 10.5h6" />
            </svg>
          }
        />
      </button>
      <HZoom
        dur={hrSpan}
        span={hrSpan / hr.z}
        onSpan={(sp) => setHz(hrSpan / sp)}
        name="ซูมแกนความถี่"
        text={`ซูมแกนความถี่ ${hr.z.toFixed(1)} เท่า`}
      />
      <button
        type="button"
        className="zb"
        onClick={() => setHz(hr.z * 2)}
        disabled={hr.z >= PSD_HZ_MAX}
        aria-label="ซูมแกนความถี่เข้า"
        title="ซูมเข้า (Ctrl หมุนล้อเมาส์ขึ้น)"
      >
        <Swap
          L={LuZoomIn}
          c={
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M20 20l-4.8-4.8M7.5 10.5h6M10.5 7.5v6" />
            </svg>
          }
        />
      </button>
      <button
        type="button"
        className="zb"
        onClick={onReset}
        aria-label="รีเซ็ตซูม"
        title="รีเซ็ต กลับทั้งไฟล์ ซูมแนวตั้งกับแนวนอน 1 เท่า"
        data-zoom-reset
      >
        <IcRefresh size={15} />
      </button>
    </span>
  );
}
