/* ภาพของเฟรมที่หยุดอยู่ในระบบจำลองบนเว็บ ซึ่งไม่มี mpv วาดภาพ · โปรแกรมจริงใช้ภาพของ mpv ได้ null เสมอ */
import { useEffect, useState } from "react";
import { inApp } from "../../lib/api";
import { frameImage } from "../../lib/vidFrames";
import type { useWatchSt } from "../../lib/watchJob";

export function useSimImage(w: ReturnType<typeof useWatchSt>, frame: number) {
  const [simImg, setSimImg] = useState<string | null>(null);
  useEffect(() => {
    if ((inApp && !(window as unknown as { __simView?: boolean }).__simView) || !w.movie || !w.table) return;
    let live = true;
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
    frameImage(w.movie, w.table, frame, 360).then(
      (u) => {
        if (live) setSimImg(u);
      },
      () => {},
    );
    return () => {
      live = false;
      document.documentElement.classList.remove("mpv-live");
    };
  }, [w.movie, w.table, frame]);
  return simImg;
}
