/* แคชภาพเต็มของภาพขยาย (BUGS ข้อ 170 ขั้น 5 · ROADMAP 28.21 28.21.1 28.21.2 28.22.4 28.24.5 28.27.6 28.27.7)
   เปิดเฟรม n โหลดภาพเต็ม PNG ±1 วินาทีรอบ n (หนัง 60 เฟรมเป็น ±60 เฟรม) ffmpeg ถอดรวดเดียวต่อก้อน ฝั่ง Rust เขียนลงโฟลเดอร์แคชของรอบ
   ยุบแล้วเปิดเฟรมเดิมหรือเฟรมในช่วงที่โหลดแล้ว ขึ้นทันที ไม่โหลดใหม่ · เดินทีละเฟรม ข้างหน้าเหลือไม่ถึงครึ่งวินาทีโหลดเพิ่มอีกครึ่งวินาที ลบที่หลุด ±1 วินาที
   ระหว่างรอ หน้าจอขยายภาพเล็กขึ้นก่อนพร้อมวงบอกเวลาที่เหลือ คิดจากระยะ keyframe ก่อนก้อนกับเวลาถอดต่อเฟรมที่วัดได้
   เปลี่ยนเรื่องหรือปิดหน้า ล้างแคชทั้งรอบ · ไปหน้าอื่นแล้วยังเก็บไว้ (ส่งเฟรมไปเป็นปกใช้ไฟล์ในแคช) · เปิดโปรแกรมใหม่กวาดทิ้งทั้งหมด (lib.rs)
   ตัวโหลดอยู่ fullCache.ts */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { VidTable } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { FullCache } from "./fullCache";
import { etaMs, perSecond } from "./grabCalc";

export function useFullCache(
  movie: string | null,
  table: VidTable | null,
  fr: Framerate | null,
  cur: number | null,
  active: boolean,
) {
  const [cache] = useState(() => new FullCache());
  const { files, loading, failed, msPer } = useSyncExternalStore(cache.subscribe, cache.get);
  useEffect(() => () => cache.reset(), [cache, movie]);
  const w = fr ? perSecond(fr) : 0;
  useEffect(() => {
    if (cur != null && movie && table && w && active) cache.show({ movie, table, cur, w });
  }, [cache, cur, movie, table, w, active]);

  // นาฬิกาของวงเวลาที่เหลือ เดินเฉพาะตอนรอ
  const seg = cur != null && !files[cur] ? loading.get(cur) : undefined;
  const waiting = !!seg;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [waiting]);
  const left =
    seg && table && cur != null
      ? Math.max(0, seg.t0 + etaMs(table.keys, seg.a, cur, msPer) - Math.max(now, seg.t0))
      : null;
  const fail = cur != null && !files[cur] && !seg ? (failed[cur] ?? null) : null;
  return { files, left, fail };
}
