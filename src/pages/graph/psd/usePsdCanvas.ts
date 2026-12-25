/* ผ้าใบของกราฟความถี่เฉลี่ย กับหมุนล้อซูม (แยกจาก usePsdDraw.tsx BUGS ข้อ 1194) */
import { useEffect, useState } from "react";
import type { P0 } from "../psdCtx";
import { useCanvas, useCanvasExport } from "../canvas";
import { useLatestRef } from "../../../lib/useLatestRef";
import { drawPsdGrid, drawPsdLines, INK, psdBox } from "./drawPsd";
import { PSD_HZ_MAX, PSM } from "../psdShared";

/** วาดกราฟลงผ้าใบ กับหมุนล้อซูม */
export function usePsdCanvas(c: P0) {
  const { psd, rise, hr, vr, psdLog, th, series, off, grids, range, top, fill, exportRef, f, hum } = c;
  const ref = useCanvas(
    (g, w, h, rr) => {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      const { L, T, PW, PH } = psdBox(c, w, h);
      const gl = drawPsdGrid(c, g, w, h);
      const rising = !!psd && rise < 1;
      if (rising) {
        g.save();
        g.beginPath();
        g.rect(L, T, PW, PH);
        g.clip();
        g.translate(0, (T + PH) * (1 - rise));
        g.scale(1, rise);
      }
      drawPsdLines(c, g, w, h, 1 / Math.max(1, rr), gl);
      if (rising) g.restore();
      g.strokeStyle = INK;
      g.lineWidth = 1;
      g.strokeRect(L + 0.5, T + 0.5, PW - 1, PH - 1);
    },
    [rise, hr.z, hr.b, vr.z, vr.b, psd, psdLog, th, series, off, grids, range, top, fill],
  );
  useCanvasExport(exportRef, ref);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const cur = f ?? hum[0]?.[0] ?? 1000;
  const hrNowRef = useLatestRef(hr);
  useEffect(() => {
    if (!box) return;
    const fn = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const h = hrNowRef.current,
        r = box.getBoundingClientRect(),
        p = Math.max(0, Math.min(1, (e.clientX - r.left - PSM.L) / Math.max(1, r.width - PSM.L - PSM.R)));
      const k = Math.max(1, Math.min(PSD_HZ_MAX, h.z * (e.deltaY < 0 ? 1.5 : 1 / 1.5))),
        u = h.b + p / h.z;
      h.setZ(k);
      h.setB(h.clampB(u - p / k, k));
    };
    box.addEventListener("wheel", fn, { passive: false });
    return () => box.removeEventListener("wheel", fn);
  }, [box, hrNowRef]);
  return { ref, box, setBox, cur };
}
export type P1 = P0 & ReturnType<typeof usePsdCanvas>;
