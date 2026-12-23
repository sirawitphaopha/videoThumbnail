/* ตัวแปลงเวลา เฟรม และตำแหน่งบนจอของเส้นเวลา แยกจาก Timeline.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173)
   เส้นแสดงได้ทั้งเรื่องหรือเฉพาะช่วง from ถึง to */
import { useEffect, useRef, useState } from "react";
import type { TimelineProps } from "./Timeline";

/** ลากเข้าใกล้คีย์เฟรมในระยะนี้ (จุดบนจอ) ปลายช่วงดูดไปติด */
const SNAP_PX = 8;

export function useTimelineView(p: TimelineProps) {
  const bar = useRef<HTMLDivElement | null>(null);
  /** กรอบนอกรวมแถวตัวเลขเวลา เป็นพื้นที่รับเมาส์ (BUGS ข้อ 175.42) */
  const root = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const v0 = Math.max(0, p.from ?? 0),
    v1 = Math.max(v0 + 1, Math.min(p.durMs, p.to ?? p.durMs));
  const frac = (ms: number) => (Math.max(v0, Math.min(v1, ms)) - v0) / (v1 - v0);
  const pct = (ms: number) => `${frac(ms) * 100}%`;
  const place = (ms: number) => ({ left: pct(ms) });
  const inWin = (ms: number) => ms >= v0 && ms <= v1;
  const msAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return v0 + Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width))) * (v1 - v0);
  };
  const frameAt = (ms: number) => Math.max(0, Math.min(p.count - 1, p.fr.frameAt(ms)));
  const keyBefore = (n: number) => {
    let k = 0;
    for (const x of p.keys) {
      if (x <= n) k = x;
      else break;
    }
    return k;
  };
  /** คีย์เฟรมที่ใกล้เฟรม n ที่สุด ถ้าห่างบนจอไม่เกิน 8 จุด ไม่งั้นคืน n เดิม (BUGS ข้อ 175.19) */
  const snapKey = (n: number) => {
    if (!p.snapKeys || !p.keys.length) return n;
    const w = bar.current?.clientWidth ?? 0;
    if (!w) return n;
    const near = p.keys.reduce((best, x) => (Math.abs(x - n) < Math.abs(best - n) ? x : best));
    const px = (Math.abs(p.fr.timeAt(near) - p.fr.timeAt(n)) / (v1 - v0)) * w;
    return px <= SNAP_PX ? near : n;
  };
  return { bar, root, width, v0, v1, frac, pct, place, inWin, msAt, frameAt, keyBefore, snapKey };
}
export type TimelineView = ReturnType<typeof useTimelineView>;
