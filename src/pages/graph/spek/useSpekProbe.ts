/* ค่าตรงจุดที่ชี้และผลตรวจของกราฟความถี่ (แยกจาก SpekView.tsx BUGS ข้อ 1194) */
import type { S4 } from "./useSpekDraw";
import { spekVerdict, SPK } from "./spekEdge";
import { label } from "../common";
import { fillTip, tip } from "../../../lib/tips";
import { useFootFit } from "../useFootFit";

/** ค่าตรงจุดที่ชี้ ผลตรวจขอบเสียง และรายชื่อช่อง */
export function useSpekProbe(pg: S4) {
  const { hov, dragging, bandRect, bands, t0, t1, fb, fz, fAt, srcOf, nyq, names, track, rate, edge } = pg;
  // เส้นตามเมาส์ เส้นตั้งบอกเวลา เส้นนอนบอกความถี่ กล่องบอก เวลา ความถี่ โน้ต ความดังตรงจุดนั้น (BUGS ข้อ 40 พี่กัน "เอาเมาส์ไปชี้ มันควรมีเส้นอะไรวิ่งด้วยไหม")
  const probe = (() => {
    if (!hov || dragging) return null;
    const PW = hov.w - SPK.L - SPK.R,
      band = bandRect(hov.h);
    if (hov.x < SPK.L || hov.x > SPK.L + PW) return null;
    const k = bands.findIndex((_, i) => {
      const b = band(i);
      return hov.y >= b.y && hov.y <= b.y + b.h;
    });
    if (k < 0) return null;
    const b = band(k),
      t = t0 + ((hov.x - SPK.L) / PW) * (t1 - t0),
      u = fb + (1 - (hov.y - b.y) / b.h) / fz,
      f = fAt(u);
    const { srcs, bins, c0, c1 } = srcOf(bands[k]);
    const col = Math.min(c1 - 1, c0 + Math.floor(((hov.x - SPK.L) / PW) * (c1 - c0))),
      bin = Math.min(bins - 1, Math.max(0, Math.floor((f / nyq) * bins)));
    let v = 0;
    for (const d of srcs) v = Math.max(v, d[col * bins + bin] ?? 0);
    const db = (v / 255) * 120 - 120;
    return {
      x: hov.x,
      y: hov.y,
      w: hov.w,
      top: SPK.T,
      height: hov.h - SPK.T - SPK.B,
      bandTop: b.y,
      t,
      f,
      db,
      ch: bands.length > 1 ? label(names, names[bands[k][0]]).code : "",
    };
  })();
  const verdict = spekVerdict(track?.codec ?? "", rate, edge);
  // คำอธิบายเต็มในปุ่ม ⓘ ต่อหัวเรื่องกับเนื้อความด้วยคำเชื่อม อ่านเป็นประโยคเดียว · หน้าคำอังกฤษเว้นวรรคหนึ่งช่อง
  const vTip = fillTip(tip(verdict.id), verdict.vals),
    vFull = vTip.w;
  // คำสั้นของผลตรวจซ่อนเมื่อแถบล่างที่ว่างไม่พอ (useFootFit.ts)
  const { footRef, tight } = useFootFit([verdict.s, vFull]);
  const chOpts: [string, string][] = [
    ["-1", "รวมทุกช่อง"],
    ...names.map((c, i) => [String(i), `${label(names, c).code} ${label(names, c).th}`] as [string, string]),
    ...(names.length > 1 ? [["-2", "แสดงทุกช่อง"] as [string, string]] : []),
  ];
  return { probe, verdict, vTip, vFull, footRef, tight, chOpts };
}
export type SpekPg = S4 & ReturnType<typeof useSpekProbe>;
