/* แบบที่ให้ AI ดู จำไว้ในเครื่อง (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.75) */
import { useState } from "react";
import { HINT_MODES, type HintMode, type HintSet } from "../api";

export type HintPick = HintMode | "own";
type Kept = { pick: HintPick; own: HintSet };
const KEY = "tagHintSet",
  FRESH: Kept = { pick: "normal", own: HINT_MODES.normal };
function read(): Kept {
  try {
    const got = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Kept> | null;
    return got?.pick === "own" || (got?.pick && got.pick in HINT_MODES)
      ? { pick: got.pick, own: { ...FRESH.own, ...got.own } }
      : FRESH;
  } catch {
    return FRESH;
  }
}
const setOf = ({ pick, own }: Kept) => (pick === "own" ? own : HINT_MODES[pick]);
/** แบบที่เลือกไว้ล่าสุด ใช้ตอนส่งเข้าคิวจากหน้าอื่น */
export const hintSetNow = () => setOf(read());
export function useHintSet() {
  const [kept, setKept] = useState(read),
    save = (next: Kept) => {
      setKept(next);
      localStorage.setItem(KEY, JSON.stringify(next));
    },
    set = setOf(kept);
  return {
    pick: kept.pick,
    set,
    /** เปิดปรับเอง เริ่มจากค่าที่ใช้อยู่ */
    choose: (pick: HintPick) => save({ pick, own: pick === "own" ? set : kept.own }),
    change: (part: Partial<HintSet>) => save({ pick: "own", own: { ...set, ...part } }),
  };
}
export type HintChoice = ReturnType<typeof useHintSet>;
