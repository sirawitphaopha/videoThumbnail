/* ฉากที่กำลังเปิดหน้าต่างทำภาพเคลื่อนไหวอยู่ (BUGS ข้อ 1113) · ตัวเล่นหยุดก่อน หน้าต่างเล่นไฟล์ที่ทำได้แทน */
import { useState } from "react";
import type { SavedScene } from "../../../lib/api";
import type { Subject } from "../useSubject";
import type { AnimReq } from "./useAnim";

export function useAnimReq(subject: Subject | null, movie: string | null, pause: () => void) {
  const [anim, setAnim] = useState<AnimReq | null>(null);
  return {
    // เปิดเรื่องอื่นแล้ว หน้าต่างของเรื่องก่อนไม่ตามมา
    anim: anim?.path === subject?.path ? anim : null,
    openAnim: (s: SavedScene) => {
      if (!subject) return;
      pause();
      setAnim({ path: subject.path, title: subject.title, movie, from: s.from, to: s.to, scene: s.name });
    },
    closeAnim: () => setAnim(null),
  };
}
