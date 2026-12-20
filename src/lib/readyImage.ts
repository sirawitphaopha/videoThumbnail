/* รูปใหม่โหลดพร้อมวาดแล้วค่อยสลับ ระหว่างรอคงรูปเดิมกับขนาดเดิมไว้ (BUGS ข้อ 873 897 พี่กัน "ภาพมันกระพริบ")
   เดิมเปลี่ยนที่อยู่รูปกับสัดส่วนกรอบทันที รูปที่ยังไม่เคยโหลดมีจังหวะที่กรอบว่างและยืดสูงก่อนรูปมา */
import { useCallback, useState } from "react";

/** รอให้รูปแรกที่เปิดได้พร้อมวาด ก่อนเปิดหน้าต่างที่มีรูปใหญ่ ไม่งั้นรูปมาระหว่างหน้าต่างกำลังขึ้น แล้วกระตุก (BUGS ข้อ 876) */
export async function imageReady(list: string[]) {
  for (const src of list) {
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
      return;
    } catch {
      /* รูปนี้เปิดไม่ได้ ลองตัวถัดไป */
    }
  }
}

export type ReadyImage = { src: string | null; aspect: number };

/** รูปที่แสดง กับรูปที่วางรอไว้ในหน้าจริงแต่ยังไม่แสดง สลับแล้วใช้ตัวรูปเดิม ไม่โหลดซ้ำ (BUGS ข้อ 897)
    เดิมโหลดรอไว้นอกหน้า พอใส่ที่อยู่ให้ช่องรูป เบราว์เซอร์โหลดอีกรอบ บางครั้งมีหนึ่งเฟรมที่ช่องว่างและยืดสูง
    next รูปที่น่าจะดูต่อ เช่นปกอีกแนว · layers ต้องวางเป็นรูปจริงทุกใบ ใช้ที่อยู่เป็น key แล้วเรียก mark ตอนโหลดเสร็จหรือเสีย drop ตอนถอดออก */
export function useSteadyImage(src: string | null, aspect: number, next: string | null) {
  const [shown, setShown] = useState<ReadyImage>({ src, aspect });
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  // ไม่มีรูปเดิมให้คงไว้ ไม่มีรูปใหม่ให้รอ หรือรูปใหม่พร้อมแล้ว เปลี่ยนเลย
  const now = !src || !shown.src || src === shown.src || done.has(src);
  if (now && (shown.src !== src || shown.aspect !== aspect)) setShown({ src, aspect });
  const cur = now ? { src, aspect } : shown;
  const layers = [...new Set([cur.src, src, next])].filter((x): x is string => !!x);
  const mark = useCallback((s: string) => setDone((d) => (d.has(s) ? d : new Set([...d, s]))), []);
  const drop = useCallback((s: string) => setDone((d) => new Set([...d].filter((x) => x !== s))), []);
  return { ...cur, layers, mark, drop };
}
