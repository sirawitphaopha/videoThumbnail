/* ขนาดจริงของเส้น กับล้อเมาส์บนเส้น (BUGS ข้อ 1112) */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { View } from "./useView";

export function useSize(box: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // หน้าที่ซ่อนอยู่กว้างศูนย์ คงค่าเดิมไว้ กลับมาแล้วไม่ต้องวาดใหม่
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = el;
      if (width) setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box]);
  return size;
}

/** หมุนล้อซูมตรงจุดที่ชี้ · Shift กับล้อ หรือปัดข้างบนแผ่นสัมผัส เลื่อนซ้ายขวา
    whole เส้นนี้แสดงทั้งเรื่องกี่เฟรม ไม่ส่งคือแสดงเฉพาะช่วงที่ซูม */
export function useWheel(box: RefObject<HTMLElement | null>, view: View, whole?: number) {
  const live = useRef({ view, whole });
  // oxlint-disable-next-line react/refs -- อ่านในตัวดักล้อเท่านั้น
  live.current = { view, whole };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const { view: v, whole: all } = live.current,
        side = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY),
        turn = side ? e.deltaX || e.deltaY : e.deltaY;
      if (side) return v.pan(turn / 1000);
      const r = el.getBoundingClientRect(),
        share = (e.clientX - r.left) / r.width,
        { a, b } = v.now();
      v.zoom(all ? share * all : a + share * (b - a), 1.002 ** turn);
    };
    // React ผูกล้อเมาส์แบบห้ามหยุดการเลื่อนของหน้า ต้องผูกเอง
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [box]);
}
