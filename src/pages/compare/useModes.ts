/* แบบที่ดู ไฟล์ที่อยู่สองข้างของเส้นแบ่ง และจุดต่าง ของหน้าเทียบเฟรม (แผน encode ชั้น 4.1) */
import { useState } from "react";
import type { Compare } from "./useCompare";
import type { Mode } from "./useShots";

/** ขยายจุดต่างกี่เท่า · ไฟล์ที่แปลงดี ๆ ต่างกันไม่กี่ระดับ เท่าเดียวมองไม่เห็น */
export const GAINS = [1, 2, 4, 8, 16, 32];
const FIRST_GAIN = 8;

export function useModes({ doc, show }: Compare) {
  const { files, base, on } = doc,
    [mode, setMode] = useState<Mode>("one"),
    [gain, setGain] = useState(0),
    [picked, setPicked] = useState(""),
    others = files.filter((f) => f.path !== on).map((f) => f.path),
    /** ข้างซ้ายของเส้นแบ่ง ต้นฉบับก่อนถ้าไม่ได้เลือก */
    left = [picked, base].find((p) => others.includes(p)) ?? others[0] ?? "";
  return {
    mode,
    left,
    gain,
    setGain,
    toggleDiff: () => setGain(gain ? 0 : FIRST_GAIN),
    setMode: (m: Mode) => {
      setMode(m);
      // ต้นฉบับอยู่ซ้าย ไฟล์ที่เทียบอยู่ขวา
      if (m === "wipe" && on === base && others[0]) show(others[0]);
    },
    /** กดไฟล์ · ตอนใช้เส้นแบ่งไฟล์ที่กดไปอยู่ขวา กดไฟล์ข้างซ้ายคือสลับข้าง */
    pick: (path: string) => {
      if (mode === "wipe" && path === left) setPicked(on);
      show(path);
    },
    /** ไฟล์ถัดไปวนรอบ */
    turn: (dir: 1 | -1) => {
      const at = files.findIndex((f) => f.path === on),
        next = files[(at + dir + files.length) % files.length];
      if (next) show(next.path);
    },
  };
}
export type Modes = ReturnType<typeof useModes>;
