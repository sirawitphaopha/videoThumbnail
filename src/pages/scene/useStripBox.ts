/* ขนาดจริงของเส้น ล้อเมาส์บนเส้น (BUGS ข้อ 1112) และคลิกขวาลากเลื่อน (ข้อ 1347) */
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

/** คลิกขวาค้างแล้วลาก เส้นเลื่อนตามมือ ภาพใต้เมาส์อยู่ใต้เมาส์ตลอด · ปล่อยนอกเส้นหรือสลับหน้าต่างก็จบ */
export function usePan(box: RefObject<HTMLElement | null>, view: View) {
  const live = useRef(view);
  // oxlint-disable-next-line react/refs -- อ่านในตัวดักเมาส์เท่านั้น
  live.current = view;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let at: number | null = null;
    const end = () => {
      at = null;
      el.classList.remove("panning");
    };
    const down = (e: PointerEvent) => {
      // กดซ้ายลากช่วงอยู่ ไม่แย่ง
      if (e.button !== 2 || e.buttons !== 2) return;
      at = e.clientX;
      el.setPointerCapture(e.pointerId);
      el.classList.add("panning");
    };
    const move = (e: PointerEvent) => {
      if (at === null) return;
      if (!(e.buttons & 2)) return end();
      live.current.pan((at - e.clientX) / el.clientWidth);
      at = e.clientX;
    };
    const up = (e: PointerEvent) => {
      if (e.button === 2) end();
    };
    // โหมดพัฒนายังมีเมนูคลิกขวาของเบราว์เซอร์ ปล่อยเมาส์แล้วจะเด้งทับ
    const quiet = (e: MouseEvent) => e.preventDefault();
    el.addEventListener("contextmenu", quiet);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("lostpointercapture", end);
    window.addEventListener("blur", end);
    return () => {
      el.removeEventListener("contextmenu", quiet);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("lostpointercapture", end);
      window.removeEventListener("blur", end);
    };
  }, [box]);
}
