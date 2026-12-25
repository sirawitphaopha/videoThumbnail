/* ข้อมูลของมุมมองความถี่เฉลี่ย ชุดเส้น จุดยอด เสียงฮัม ผลตรวจ ช่วงแกน
   แยกจาก PsdView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { useMemo, useState } from "react";
import { type PsdProps, usePsdSeries } from "./psd/usePsdSeries";
import { usePsdChecks } from "./psd/usePsdChecks";
import { useGrab, useVRange, vWindow } from "./lanes/vrange";
import { cubicAt, PSM } from "./psdShared";
import { useRise } from "./lanes/Speakers";

export function usePsdData(p: PsdProps) {
  const {
    codec,
    filePath,
    onReset,
    resetN,
    scroller,
    psd,
    names,
    psdCh,
    setPsdCh,
    psdLog,
    setPsdLog,
    psdSize,
    setPsdSize,
    th,
    ov,
    t0,
    t1,
    zoomBox,
    onPick,
    f,
    setF,
    fileName,
    save,
    exportRef,
    plotRef,
    toast,
  } = p;
  const g1 = { ...p, ...usePsdSeries(p) };
  const { nyq, series, off, setOff, shown, fOf, peaks, hum, topF } = g1;
  const g2 = { ...g1, ...usePsdChecks(g1) };
  const { checks } = g2;
  // ซูมแกนนอน (แกนความถี่) hr.z เท่า ขอบซ้ายของช่วงที่เห็น hr.b เป็นสัดส่วนบนแกน (พี่กันถาม 9 พ.ย. 2569 "แล้วซูมแนวนอนหายไปไหน")
  const hr = useVRange(resetN);
  const uOf = (fr: number) =>
    psdLog ? (Math.log10(Math.max(fr, 20)) - Math.log10(20)) / (Math.log10(nyq) - Math.log10(20)) : fr / nyq;
  const X = (fr: number, w: number) => PSM.L + (uOf(fr) - hr.b) * hr.z * (w - PSM.L - PSM.R);
  /* หน้าตาแบบ Audacity (พี่กันส่งภาพหน้าต่าง Frequency Analysis ของ Audacity มา 7 พ.ย. 2569 *"กราฟมันยังไม่เหมือนใน audicity เลย"*)
     ระบายทึบสีเดียวใต้เส้น · แกน dB ปรับตามเสียงจริง ขีดทุก 6 dB · เส้นตารางถี่ทุกหลัก (20 30 40 … 100 200 300 …) เปิดปิดได้
     ช่วง dB เลือกได้ (แทนแถบซูมแนวตั้งของ Audacity) · บอกค่าที่ชี้กับยอดใกล้สุดในช่องใต้กราฟ วงกลมที่ยอด */
  const [grids, setGrids] = useState(true);
  // สีทึบใต้เส้น ใช้กับทุกโหมด ค่าตั้งต้นปิด (แคลร์ตั้ง หลายเส้นซ้อนแล้วสีขุ่น) · BUGS ข้อ 20 พี่กัน "ให้มีตัวเลือกในนี้เลยว่าจะเเสดงสีทึบไหม"
  const [fill, setFillRaw] = useState(() => {
    try {
      return localStorage.getItem("graph-psd-fill") === "1";
    } catch {
      return false;
    }
  });
  const setFill = (v: boolean) => {
    setFillRaw(v);
    try {
      localStorage.setItem("graph-psd-fill", v ? "1" : "0");
    } catch {
      /* เก็บไม่ได้ ใช้ค่าในหน้าไปก่อน */
    }
  };
  const [range, setRange] = useState(90);
  const start = psdLog ? Math.max(1, Math.ceil(20 / fOf(1))) : 0;
  const vr = useVRange(resetN);
  const fullTop = useMemo(() => {
    if (!psd) return 0;
    let m = -150;
    for (const d of psd.db) for (let i = start; i < d.length; i++) m = Math.max(m, d[i]);
    return Math.min(0, Math.ceil(m / 6) * 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [psd, start]);
  const { lo, hi: top } = vWindow(fullTop - range, fullTop, vr);
  // กราฟค่อย ๆ โตจากพื้นขึ้นมา ไม่แวบมา (พี่กันสั่ง 9 พ.ย. 2569 "ตอนแสดงเราอยากให้มันมีอนิเมชันตอนแสดง ไม่ใช่แวบมา")
  const rise = useRise(psd);
  const grab = useGrab({
    canX: hr.z > 1,
    canY: vr.z > 1,
    span: 1 / hr.z,
    center: hr.b + 0.5 / hr.z,
    onX: (c) => hr.setB(hr.clampB(c - 0.5 / hr.z, hr.z)),
    z: vr.z,
    b: vr.b,
    left: PSM.L,
    right: PSM.R,
    top: PSM.T,
    bottom: PSM.B,
    onY: (b) => vr.setB(vr.clampB(b, vr.z)),
  });
  /* ค่าที่วาดต่อจุดภาพ ใช้หลักเดียวกับ Audacity (อ่านจาก au3-fft/SpectrumAnalyst.cpp GetProcessedValue · เขียนเอง ไม่ได้คัดลอก Audacity ใช้ GPL)
     จุดภาพแคบกว่าหนึ่งช่องความถี่ (เสียงต่ำบนแกนล็อก) ลากเส้นโค้งผ่าน 4 ช่องข้างเคียง เส้นจึงเนียน ไม่เป็นหยักตรง ๆ แบบเดิม
     จุดภาพครอบหลายช่อง ใช้ค่าเฉลี่ยถ่วงตามส่วนที่ครอบ */
  const binHz = (psd?.rate ?? 48000) / (psd?.size ?? 4096);
  const valRange = (d: number[], f0: number, f1: number) => {
    let b0 = f0 / binHz,
      b1 = f1 / binHz;
    if (b1 - b0 < 1) {
      const mid = (b0 + b1) / 2,
        i = Math.max(0, Math.min(d.length - 4, Math.floor(mid) - 1));
      return cubicAt(d[i], d[i + 1], d[i + 2], d[i + 3], mid - i);
    }
    b0 = Math.max(0, b0);
    b1 = Math.min(d.length - 1, b1);
    let s = 0,
      i0 = Math.floor(b0),
      i1 = Math.floor(b1);
    if (i1 > i0) {
      s += d[i0] * (i0 + 1 - b0);
      for (let i = i0 + 1; i < i1; i++) s += d[i];
      s += d[i1] * (b1 - i1);
    } else s = d[i0] * (b1 - b0);
    return s / Math.max(1e-9, b1 - b0);
  };
  const fAt = (x: number, PW: number) => {
    const u = hr.b + x / PW / hr.z;
    return psdLog ? 20 * Math.pow(nyq / 20, u) : Math.max(0, u * nyq);
  };
  /** ยอดทุกยอดย่อยแบบ Audacity (FindPeak) ใช้กับช่องยอดใกล้สุด · ตำแหน่งจริงคิดด้วยพาราโบลาผ่าน 3 ช่อง
      (เส้นโค้งผ่าน 4 ช่องแบบ Audacity เลื่อนยอดฮัม 50 Hz ไปเป็น 51 Hz เจอตอนตรวจภาพ · พาราโบลาบนค่า dB ของหน้าต่าง Hann ได้ 50 Hz) */
  const allPeaks = useMemo(() => {
    if (!psd) return [] as [number, number][];
    const d = psd.db[0],
      out: [number, number][] = [];
    for (let b = 1; b < d.length - 1; b++) {
      if (!(d[b] > d[b - 1] && d[b] >= d[b + 1]) || d[b] < -100) continue;
      const a = d[b - 1],
        c = d[b + 1],
        den = a - 2 * d[b] + c,
        p = den ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
      out.push([(b + p) * binHz, d[b] - 0.25 * (a - c) * p]);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [psd]);
  const Yof = (d: number, h: number) =>
    PSM.T + ((top - Math.max(lo, Math.min(top, d))) / (top - lo)) * (h - PSM.T - PSM.B);
  return {
    nyq,
    series,
    off,
    setOff,
    shown,
    fOf,
    peaks,
    hum,
    topF,
    checks,
    hr,
    uOf,
    X,
    grids,
    setGrids,
    fill,
    setFillRaw,
    setFill,
    range,
    setRange,
    start,
    vr,
    fullTop,
    lo,
    top,
    rise,
    grab,
    binHz,
    valRange,
    fAt,
    allPeaks,
    Yof,
    codec,
    filePath,
    onReset,
    resetN,
    scroller,
    psd,
    names,
    psdCh,
    setPsdCh,
    psdLog,
    setPsdLog,
    psdSize,
    setPsdSize,
    th,
    ov,
    t0,
    t1,
    zoomBox,
    onPick,
    f,
    setF,
    fileName,
    save,
    exportRef,
    plotRef,
    toast,
  };
}
