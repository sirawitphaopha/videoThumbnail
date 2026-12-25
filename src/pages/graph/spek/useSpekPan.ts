/* ช่องที่ดู ซูม แกน และการลากของกราฟความถี่ (แยกจาก SpekView.tsx BUGS ข้อ 1194) */
import { useCallback, useEffect, useRef, useState } from "react";
import { CommonProps } from "../loud/useLoud";
import type { GOverview, GTrack, GWindow } from "../../../lib/api";
import { Prefs, spekRamp, Theme } from "../common";
import { SPK } from "./spekEdge";
import { useLatestRef } from "../../../lib/useLatestRef";
import { useOnChange } from "../../../lib/useOnChange";

const SPEK_LOG_MIN = 20;
/** ขอบล่างของช่วงที่เห็น ไม่หลุดหัวท้ายแกน · z คือซูมกี่เท่า */
const clampB = (b: number, z: number) => Math.max(0, Math.min(1 - 1 / z, b));

export type SpekProps = CommonProps & {
  onBusy: (on: boolean) => void;
  held: GWindow | null;
  resetN: number;
  tools?: React.ReactNode;
  light: boolean;
  onPanT: (center: number) => void;
  ov: GOverview;
  win: GWindow | null;
  track: GTrack | undefined;
  fileName: string;
  names: string[];
  t0: number;
  t1: number;
  zoomBox: React.ReactNode;
  scmap: Prefs["scmap"];
  setScmap: (v: Prefs["scmap"]) => void;
  th: Theme;
  audioOnly: boolean;
  play: () => void;
  at: number;
  axis: "lin" | "log";
  setAxis: (v: "lin" | "log") => void;
  res: "fine" | "coarse";
  setRes: (v: "fine" | "coarse") => void;
};
/** ช่องที่ดู ซูมแนวตั้ง และแกนความถี่ */
export function useSpekAxis(pg: SpekProps) {
  const { track, scmap, th, light, resetN, t1, t0, ov } = pg;
  // ช่องที่ดู −1 รวมทุกช่อง · −2 แสดงทุกช่องเรียงลงมา · ตัวเลขคือช่องเดียว (BUGS ข้อ 14 พี่กัน "ถ้ามันมีหลาย ch ก็เรียงกันลงมาเลย")
  const [ch, setCh] = useState(-1);
  const rate = track?.rate ?? 48000,
    nyq = rate / 2;
  const ramp = spekRamp(scmap, th.ramp, light);
  const toolBox = useRef<HTMLDivElement>(null),
    areaRef = useRef<HTMLDivElement>(null),
    vsRef = useRef<HTMLDivElement>(null),
    vsDragRef = useRef(false);
  // ซูมแนวตั้ง fz เท่า ขอบล่างของช่วงที่เห็น fb เป็นสัดส่วนของแกน (เส้นตรงหรือล็อก) · ซูมแล้วคงกึ่งกลางเดิม
  const [fz, setFzRaw] = useState(1),
    [fb, setFb] = useState(0);
  const fzNowRef = useLatestRef(fz);
  useOnChange([resetN], () => {
    setFzRaw(1);
    setFb(0);
  });
  const setFz = useCallback(
    (z: number) => {
      const old = fzNowRef.current;
      if (z === old) return;
      setFb((b) => clampB(b + 1 / old / 2 - 1 / z / 2, z));
      setFzRaw(z);
    },
    [fzNowRef],
  );
  const canPan = fz > 1 || t1 - t0 < ov.duration - 0.01;
  return { ch, setCh, rate, nyq, ramp, toolBox, areaRef, vsRef, vsDragRef, fz, fb, setFb, setFz, canPan };
}
export type S1 = SpekProps & ReturnType<typeof useSpekAxis>;

/** จุดที่ชี้ กับขนาดกราฟตอนที่ชี้ */
type Hov = { x: number; y: number; w: number; h: number };

/** ลากเลื่อนกราฟ ชี้เมาส์ และหมุนล้อ */
export function useSpekPan(pg: S1) {
  const { res, win, held, names, ch, axis, nyq, canPan, fb, t0, t1, onBusy, fz, setFb, ov, onPanT, vsRef, areaRef } =
    pg;
  const [dragging, setDragging] = useState(false);
  const dragFrom = useRef<{ x: number; y: number; fb: number; c: number; span: number; pw: number; ph: number } | null>(
    null,
  );
  // ภาพรวมใช้ข้อมูลทั้งไฟล์ที่อ่านไว้แล้ว ไม่ใช้ช่วงที่อ่านคมตอนซูม
  const W = res === "fine" ? win : null,
    H = res === "fine" ? held : null;
  const all = names.map((_, i) => i).filter((i) => names[i] !== "LFE");
  const mixed = all.length ? all : [0];
  const bands: number[][] = ch === -2 ? (names.length ? names.map((_, i) => [i]) : [[0]]) : [ch >= 0 ? [ch] : mixed];
  const GAP = 14;
  const bandRect = (h: number) => {
    const PH = h - SPK.T - SPK.B,
      n = bands.length,
      bh = (PH - GAP * (n - 1)) / n;
    return (k: number) => ({ y: SPK.T + k * (bh + GAP), h: bh });
  };
  // แถวบนจอเป็นความถี่เท่าไหร่ · u คือสัดส่วนจากล่างของแกนทั้งหมด
  const fAt = (u: number) => (axis === "log" ? SPEK_LOG_MIN * Math.pow(nyq / SPEK_LOG_MIN, u) : u * nyq);
  const uOf = (f: number) =>
    axis === "log" ? Math.log(Math.max(SPEK_LOG_MIN, f) / SPEK_LOG_MIN) / Math.log(nyq / SPEK_LOG_MIN) : f / nyq;
  const panDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canPan || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    dragFrom.current = {
      x: e.clientX,
      y: e.clientY,
      fb,
      c: (t0 + t1) / 2,
      span: t1 - t0,
      pw: Math.max(1, r.width - SPK.L - SPK.R),
      ph: Math.max(1, bandRect(r.height)(0).h),
    };
    setDragging(true);
    setHov(null);
    onBusy(true);
  };
  const [hov, setHov] = useState<Hov | null>(null);
  const panMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragFrom.current;
    if (!d) {
      const cv = e.currentTarget,
        r = cv.getBoundingClientRect();
      setHov({ x: e.clientX - r.left, y: e.clientY - r.top, w: cv.clientWidth, h: cv.clientHeight });
      return;
    }
    if (fz > 1) setFb(clampB(d.fb + (e.clientY - d.y) / d.ph / fz, fz));
    if (d.span < ov.duration - 0.01) onPanT(d.c - ((e.clientX - d.x) / d.pw) * d.span);
  };
  const panEnd = () => {
    if (dragFrom.current) onBusy(false);
    dragFrom.current = null;
    setDragging(false);
  };
  const vsTo = (y: number) => {
    const r = vsRef.current!.getBoundingClientRect();
    setFb(clampB(1 - (y - r.top) / r.height - 1 / fz / 2, fz));
  };
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const fn = (e: WheelEvent) => {
      if (fz <= 1 || e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      setFb((b) => clampB(b + (e.deltaY < 0 ? 0.25 : -0.25) / fz, fz));
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  }, [fz, areaRef, setFb]);
  return { dragging, W, H, mixed, bands, bandRect, fAt, uOf, panDown, hov, setHov, panMove, panEnd, vsTo };
}
export type S2 = S1 & ReturnType<typeof useSpekPan>;
