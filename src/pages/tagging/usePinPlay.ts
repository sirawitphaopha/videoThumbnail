/* ดูฉากเสร็จจากหมุด เริ่มก่อนหมุดสามสิบวินาที จบตรงที่ตั้งไว้ (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.64 1.72)
   จำว่ากำลังดูหมุดไหนไว้ที่เดียว ปุ่มในแถวบนกับหมุดในแถวล่างจึงตรงกัน ตัวเล่นมีตัวเดียวอยู่แล้ว */
import { useSyncExternalStore } from "react";
import type { TagPin } from "../../lib/api";
import { endWhy, patchPin, pinName, pinRange } from "../../lib/tagging/pins";
import type { PinProps } from "./PinTools";

let now: string | null = null;
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const set = (id: string | null) => {
  now = id;
  subs.forEach((f) => f());
};

export function usePinPlay({ pg, tags, saves, why, play, clock, frameAt }: PinProps) {
  const id = useSyncExternalStore(sub, () => now),
    /** หมุดที่กำลังดู เล่นช่วงอื่นหรือหยุดแล้วไม่นับ */
    pin = (play.on && !play.own && tags?.pins.find((p) => p.id === id)) || null,
    // ภาพที่เห็นอยู่คือภาพสุดท้ายที่เก็บ จึงจบที่ต้นเฟรมถัดไป
    here = () => clock(Math.min(pg.stage.count, pg.stage.frame + 1));
  return {
    pin,
    watch: (p: TagPin) => {
      const { from, to } = pinRange(p, tags?.file.duration ?? 0),
        a = frameAt(from);
      set(p.id);
      play.once({ a, b: Math.min(pg.stage.count, Math.max(a + 1, frameAt(to))) });
    },
    stop: play.stop,
    /** ตั้งจุดจบตรงนี้ไม่ได้เพราะอะไร */
    endWhy: (p: TagPin) => why ?? endWhy(p, here()),
    /** หนังหยุดแล้วเห็นภาพสุดท้ายที่ตั้งไว้ */
    endHere: (p: TagPin) => {
      const end = here();
      if (why || endWhy(p, end)) return;
      play.stop();
      void saves.change(`ตั้งจุดจบของ${pinName(p)}`, (b) => patchPin(b, p.id, { end }));
    },
  };
}
export type PinPlay = ReturnType<typeof usePinPlay>;
