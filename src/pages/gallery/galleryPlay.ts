/* เล่นภาพเคลื่อนไหวกับฉากในช่องของคลังภาพ ชี้แล้วเล่น เล่นได้ทีละช่อง (BUGS ข้อ 1113)
   ออกจากช่อง เลื่อน สลับหน้า หรือหน้าต่างไม่อยู่หน้าสุด หยุดหมด · ดักที่กล่องเลื่อนตัวเดียว ไม่ใช่ทุกช่อง */
import { useEffect, useSyncExternalStore, type RefObject } from "react";

/** กวาดเมาส์ผ่านหลายช่อง ไม่เปิดไฟล์ทุกช่องที่ผ่าน */
const REST_MS = 140;

let playing: string | null = null;
const subs = new Set<() => void>();
const put = (key: string | null) => {
  if (key === playing) return;
  playing = key;
  subs.forEach((f) => f());
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** ช่องนี้กำลังเล่นไหม */
export const usePlaying = (key: string) => useSyncExternalStore(sub, () => playing === key);

const cellAt = (e: PointerEvent) =>
  (e.target as Element).closest<HTMLElement>('[data-gal-item][data-kind="anim"], [data-gal-item][data-kind="scene"]')
    ?.dataset.galItem ?? null;

/** on เป็นเท็จเมื่อหน้าซ่อนอยู่หรือมีของเปิดทับ */
export function useHoverPlay(box: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = box.current;
    if (!el || !on) return;
    let aim: string | null = null,
      timer = 0;
    const point = (key: string | null) => {
      if (key === aim) return;
      aim = key;
      window.clearTimeout(timer);
      put(null);
      if (key) timer = window.setTimeout(() => document.hasFocus() && put(key), REST_MS);
    };
    const move = (e: PointerEvent) => point(e.pointerType === "touch" ? null : cellAt(e)),
      stop = () => point(null);
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", stop);
    el.addEventListener("scroll", stop, { passive: true });
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      stop();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", stop);
      el.removeEventListener("scroll", stop);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [box, on]);
}
