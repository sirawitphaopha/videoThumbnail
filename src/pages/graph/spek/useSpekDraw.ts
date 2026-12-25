/* ข้อมูลและการวาดกราฟความถี่ลงผ้าใบ (แยกจาก SpekView.tsx BUGS ข้อ 1194) */
import { useMemo } from "react";
import type { S2 } from "./useSpekPan";
import { dec, label, rulerTicks } from "../common";
import { edgeOf, SPK } from "./spekEdge";
import { drawMatrix, lut } from "../draw";
import { exportCanvas, screenK, useCanvas, useExport } from "../canvas";

/** ป้ายความถี่บนแกน · ต่ำกว่า 1 kHz เป็น Hz */
const hzTxt = (f: number) => (f >= 1000 ? `${+(f / 1000).toFixed(f >= 10000 ? 0 : 1)} kHz` : `${Math.round(f)} Hz`);

/** ข้อมูลของช่องที่ดู ขอบบนของเสียง และสีหมึก */
export function useSpekData(pg: S2) {
  const { W, ov, t0, t1, ch, mixed, nyq, light } = pg;
  // ข้อมูลของชุดช่องหนึ่ง (รวมเป็นค่าสูงสุดของทุกช่องในชุด)
  const srcOf = (set: number[]) => {
    const srcs = set.map((i) => (W ? dec(W.spec[i]) : dec(ov.spec[i])));
    const bins = W ? W.bins : ov.specBins,
      cols = W ? Math.round(srcs[0].length / bins) : ov.specCols;
    const c0 = W ? 0 : Math.floor((t0 / ov.duration) * cols),
      c1 = W ? cols : Math.max(c0 + 1, Math.ceil((t1 / ov.duration) * cols));
    return { srcs, bins, cols, c0, c1 };
  };
  // ขอบบนของเสียง จากช่องรวมของช่วงที่เห็น
  const edge = useMemo(() => {
    const { srcs, bins, c0, c1 } = srcOf(ch >= 0 ? [ch] : mixed);
    return edgeOf(srcs, bins, c0, c1, nyq);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ov, W, t0, t1, ch]);
  const ink = light
    ? { bg: "#ffffff", line: "#333333", title: "#1c1c1c", sub: "#555555", tick: "#333333" }
    : { bg: "#000000", line: "#ffffff", title: "#ffffff", sub: "#d8d8d8", tick: "#e6e6e6" };
  return { srcOf, edge, ink };
}
export type S3 = S2 & ReturnType<typeof useSpekData>;

/** วาดกราฟความถี่ลงผ้าใบ */
export function useSpekDraw(pg: S3) {
  const {
    ink,
    ramp,
    bandRect,
    bands,
    srcOf,
    fAt,
    fb,
    fz,
    nyq,
    W,
    H,
    t1,
    t0,
    uOf,
    axis,
    names,
    light,
    toolBox,
    fileName,
    ch,
    mixed,
    track,
    rate,
    ov,
    scmap,
    th,
    res,
    exportRef,
  } = pg;
  const drawSpek = (g: CanvasRenderingContext2D, w: number, h: number, full: boolean) => {
    g.fillStyle = ink.bg;
    g.fillRect(0, 0, w, h);
    const { L, R, T, B } = SPK,
      PW = w - L - R,
      PH = h - T - B,
      colors = lut([...ramp]),
      band = bandRect(h);
    bands.forEach((set, k) => {
      const { y, h: bh } = band(k);
      const { srcs, bins, c0, c1 } = srcOf(set);
      const rows = Math.max(32, Math.min(512, Math.round(bh)));
      const binAt = (row: number, nb: number) =>
        Math.min(nb - 1, Math.max(0, Math.floor((fAt(fb + (row + 0.5) / rows / fz) / nyq) * nb)));
      const map = Array.from({ length: rows }, (_, r) => binAt(r, bins));
      drawMatrix(g, L, y, PW, bh, c1 - c0, rows, colors, (row, col) => {
        let m = 0;
        const b = map[row];
        for (const d of srcs) m = Math.max(m, d[(c0 + col) * bins + b]);
        return m;
      });
      // ระหว่างลาก ส่วนที่เคยอ่านคมแล้ววาดทับตรงตำแหน่งใหม่
      if (!W && H) {
        const hs = set.map((i) => dec(H.spec[i])),
          hb = H.bins,
          hc = Math.round(hs[0].length / hb),
          hmap = Array.from({ length: rows }, (_, r) => binAt(r, hb)),
          kx = PW / (t1 - t0 || 1);
        g.save();
        g.beginPath();
        g.rect(L, y, PW, bh);
        g.clip();
        drawMatrix(g, L + (H.t0 - t0) * kx, y, (H.t1 - H.t0) * kx, bh, hc, rows, colors, (row, col) => {
          let m = 0;
          const b = hmap[row];
          for (const d of hs) m = Math.max(m, d[col * hb + b]);
          return m;
        });
        g.restore();
      }
      g.strokeStyle = ink.line;
      g.lineWidth = 1;
      g.strokeRect(L - 0.5, y - 0.5, PW + 1, bh + 1);
      // แกนความถี่ของแถบนี้
      g.fillStyle = ink.tick;
      g.font = "11.5px Sarabun, sans-serif";
      g.textBaseline = "middle";
      g.textAlign = "right";
      const u0 = fb,
        u1 = fb + 1 / fz,
        yOf = (f: number) => y + bh * (1 - (uOf(f) - u0) / (u1 - u0));
      let ticks: number[];
      if (axis === "log")
        ticks = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter((f) => f <= nyq);
      else {
        const f0 = fAt(u0),
          fSpan = fAt(u1) - f0,
          fs = [100, 250, 500, 1000, 2000, 4000, 8000, 16000].find((x) => (bh * x) / fSpan >= 24) ?? 32000;
        ticks = [];
        for (let f = Math.ceil(f0 / fs) * fs; f <= f0 + fSpan + 1; f += fs) ticks.push(f);
      }
      let lastY = Infinity;
      for (const f of ticks) {
        const ty = yOf(f);
        if (ty < y - 1 || ty > y + bh + 1 || lastY - ty < 16) continue;
        lastY = ty;
        g.fillRect(L - 5, Math.round(ty), 5, 1);
        g.fillText(hzTxt(f), L - 8, ty);
      }
      // ชื่อช่องมุมซ้ายบนของแถบ เมื่อแสดงทุกช่อง
      if (bands.length > 1) {
        const nm = `${label(names, names[set[0]]).code} ${label(names, names[set[0]]).th}`;
        g.font = "700 12px Sarabun, sans-serif";
        g.textAlign = "left";
        g.textBaseline = "top";
        const tw = g.measureText(nm).width;
        g.fillStyle = light ? "rgba(255,255,255,.85)" : "rgba(0,0,0,.6)";
        g.fillRect(L + 6, y + 6, tw + 12, 20);
        g.fillStyle = ink.title;
        g.fillText(nm, L + 12, y + 9);
      }
    });
    const room = full ? Infinity : w - L - R - (toolBox.current?.offsetWidth ?? 450) - 16;
    const fit = (txt: string) => {
      if (g.measureText(txt).width <= room) return txt;
      let n = txt.length;
      while (n > 1 && g.measureText(txt.slice(0, n) + "…").width > room) n--;
      return txt.slice(0, n) + "…";
    };
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    g.fillStyle = ink.title;
    g.font = "700 13.5px Sarabun, sans-serif";
    g.fillText(fit(fileName), L, 22);
    g.fillStyle = ink.sub;
    g.font = "12px Sarabun, sans-serif";
    const chTxt =
      ch === -2
        ? `${names.length} channels separately`
        : ch < 0
          ? `${mixed.length} channels mixed`
          : `channel ${label(names, names[ch]).code}`;
    g.fillText(
      fit(
        `${track?.codec ?? ""}, ${rate.toLocaleString("en-US")} Hz${track?.bits ? `, ${track.bits}-bit` : ""}, ${chTxt}, ${axis === "log" ? "log" : "linear"}`,
      ),
      L,
      42,
    );
    g.fillStyle = ink.tick;
    g.font = "11.5px Sarabun, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "top";
    for (const { x, label: lb } of rulerTicks(t0, t1, 10)) {
      const px = L + ((x - t0) / (t1 - t0 || 1)) * PW;
      g.fillRect(Math.round(px), T + PH, 1, 5);
      g.fillText(lb, px, T + PH + 8);
    }
    const bx = L + PW + 18,
      grad = g.createLinearGradient(0, T, 0, T + PH);
    ramp
      .slice()
      .reverse()
      .forEach((c, i, a) => grad.addColorStop(i / (a.length - 1), c));
    g.fillStyle = grad;
    g.fillRect(bx, T, 12, PH);
    g.strokeStyle = ink.line;
    if (light) g.strokeRect(bx - 0.5, T - 0.5, 13, PH + 1);
    g.fillStyle = ink.tick;
    g.textAlign = "left";
    g.textBaseline = "middle";
    for (let d = 0; d >= -120; d -= 20) {
      const yy = T + PH * (-d / 120);
      g.fillRect(bx + 12, Math.round(yy), 4, 1);
      g.fillText(`${d === 0 ? "0" : "−" + -d} dB`, bx + 20, yy);
    }
  };
  const ref = useCanvas(
    (g, w, h) => drawSpek(g, w, h, false),
    [ov, W, H, t0, t1, ch, scmap, th, light, fz, fb, axis, res, names.length],
  );
  useExport(exportRef, (outW) => {
    const cv = ref.current;
    if (!cv) return null;
    // ผ้าใบในแรม ไม่ต้องดึงภาพจากการ์ดจอกลับตอนแปลงเป็น PNG (BUGS ข้อ 174.12)
    const r = outW ? outW / cv.clientWidth : screenK(),
      out = exportCanvas(Math.round(cv.clientWidth * r), Math.round(cv.clientHeight * r));
    const g = out.getContext("2d");
    if (!g) return null;
    g.setTransform(r, 0, 0, r, 0, 0);
    drawSpek(g, cv.clientWidth, cv.clientHeight, true);
    return out;
  });
  return { ref };
}
export type S4 = S3 & ReturnType<typeof useSpekDraw>;
