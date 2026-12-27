/* หมุนล้อเมาส์บนแถบความดังแล้วเพิ่มลดเสียง ใช้ร่วมกันสามหน้า ดูหนัง กราฟเสียง แก้ซับ (BUGS ข้อ 1249)
   หน้าดูหนังหมุนบนจอหนังได้ด้วย (BUGS ข้อ 1249.1)
   หมุนขึ้นดังขึ้น หมุนลงเบาลง รอบละ 5 แบบ MPC-HC */
import { useEffect, useRef, type RefObject } from "react";
import { useLatestRef } from "./useLatestRef";

const NOTCH = 100,
  STEP = 5;
/** ล้อบางรุ่นส่งมาเป็นบรรทัดหรือเป็นหน้า คูณให้เป็นจุดภาพก่อน */
const PX = [1, 33, 800];

/** สะสมระยะหมุนจนครบรอบแล้วขยับความดัง · ทัชแพดส่งมาทีละนิด เศษที่เหลือเก็บไว้รอบหน้า */
export function turnVolume(volume: number, max: number, rest: number, delta: number, mode = 0) {
  const sum = rest - delta * (PX[mode] ?? 1),
    turns = Math.trunc(sum / NOTCH);
  return { volume: Math.min(max, Math.max(0, volume + turns * STEP)), rest: sum - turns * NOTCH };
}

/** เมาส์อยู่บนแผงที่ลอยทับจอหนัง เช่นรายละเอียดไฟล์ ล้อเลื่อนแผงนั้นตามปกติ ไม่ปรับเสียง */
const overPanel = (at: EventTarget | null) => at instanceof Element && !!at.closest("[data-overmpv], [role=dialog]");

/** คืน ref ให้กล่องที่หมุนล้อได้ · off คือแถบปิดอยู่ ล้อไม่ทำงาน · at กล่องที่มี ref ของตัวเองอยู่แล้ว */
export function useVolumeWheel<T extends HTMLElement>(
  volume: number,
  max: number,
  set: (v: number) => void,
  off = false,
  at?: RefObject<T | null>,
) {
  const own = useRef<T>(null),
    box = at ?? own,
    now = useLatestRef({ volume, max, set, off });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let rest = 0;
    const wheel = (e: WheelEvent) => {
      const s = now.current;
      if (s.off || e.ctrlKey || overPanel(e.target)) return;
      e.preventDefault();
      const next = turnVolume(s.volume, s.max, rest, e.deltaY, e.deltaMode);
      rest = next.rest;
      if (next.volume === s.volume) return;
      // หมุนเร็วหลายรอบก่อนหน้าจอวาดใหม่ รอบถัดไปต้องต่อจากค่านี้
      now.current = { ...s, volume: next.volume };
      s.set(next.volume);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [box, now]);
  return box;
}
