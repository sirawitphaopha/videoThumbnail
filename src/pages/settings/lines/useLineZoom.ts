/* ช่วงที่ดูของกราฟบรรทัดโค้ด นับเป็นลำดับ commit ไม่ใช่เวลา (BUGS ข้อ 214)
   ยกวิธีซูมจากหน้ากราฟเสียง useGraphView.ts · ซูมตรึงจุดที่ชี้ไว้ที่เดิม · ซูมออกสุดเห็นทุก commit
   ซูมเข้าสุดเห็น MIN_SPAN commit · เส้น commit ย่อยขึ้นเมื่อแต่ละ commit ห่างกันอย่างน้อย COMMIT_GAP_PX จุดบนจอ */
import { useCallback, useState } from "react";

/** ซูมเข้าสุดเห็นกี่ช่วง commit (แคลร์ตั้ง) */
export const MIN_SPAN = 8;
/** เส้น commit ย่อยขึ้นเมื่อ commit ห่างกันอย่างน้อยกี่จุดบนจอ (แคลร์ตั้ง ตามที่พี่กันเสนอให้กำหนดเป็น px) */
export const COMMIT_GAP_PX = 8;

export function useLineZoom(N: number) {
  const full = Math.max(1, N - 1);
  const [view, setView] = useState<[number, number]>([0, full]);
  // จำนวนจุดเปลี่ยน (เช่น มี commit ใหม่ระหว่างเปิดหน้า) ช่วงที่ดูทั้งหมดยังเห็นทั้งหมด ช่วงที่ซูมอยู่บีบให้อยู่ในข้อมูล
  const [size, setSize] = useState(full);
  if (size !== full) {
    setSize(full);
    setView(([a, b]) =>
      b - a >= full - 1.5 && b >= full - 1.5
        ? [0, full]
        : [Math.max(0, Math.min(a, full - MIN_SPAN)), Math.min(full, b)],
    );
  }
  const [a, b] = view,
    span = b - a;
  const zoomed = span < full - 0.01;
  /** ตั้งความยาวช่วงตรง ๆ ซูมรอบจุด at (ค่าตั้งต้นกลางช่วงเดิม) */
  const setSpan = useCallback(
    (ns: number, at?: number) => {
      setView(([a0, b0]) => {
        const s0 = b0 - a0;
        const s = Math.max(Math.min(MIN_SPAN, full), Math.min(full, ns));
        if (s >= full - 0.01) return [0, full];
        const anchor = at ?? (a0 + b0) / 2,
          rel = (anchor - a0) / (s0 || 1);
        const na = Math.max(0, Math.min(full - s, anchor - rel * s));
        return [na, na + s];
      });
    },
    [full],
  );
  const zoomBy = useCallback((f: number, at?: number) => setSpan(span * f, at), [setSpan, span]);
  /** เลื่อนให้กลางช่วงอยู่ที่ c */
  const panTo = useCallback(
    (c: number) =>
      setView(([a0, b0]) => {
        const s = b0 - a0,
          na = Math.max(0, Math.min(full - s, c - s / 2));
        return [na, na + s];
      }),
    [full],
  );
  // ยืดแนวตั้ง 1 เท่าคือยอดสูงสุดชนขอบพอดี (BUGS ข้อ 214.4) อยู่ที่นี่ให้ปุ่มล้างการซูมคืนได้ทั้งสองแนว (BUGS ข้อ 226)
  const [vz, stretch] = useState(1);
  /** เลื่อนขึ้นไปดูจากค่าเท่าไหร่ คิดเป็นสัดส่วนของยอดสูงสุด 0 คือเห็นฐาน (BUGS ข้อ 1308) */
  const [vy, setVy] = useState(0);
  const setVz = useCallback((v: number) => {
    stretch(v);
    // ไม่ได้ยืดแล้วเห็นครบทั้งความสูง ไม่มีที่ให้เลื่อน
    if (v <= 1) setVy(0);
  }, []);
  const reset = useCallback(() => {
    setView([0, full]);
    setVz(1);
  }, [full, setVz]);
  /** ดูช่วง commit lo ถึง hi ตรง ๆ (ตัวกรองเดือน BUGS ข้อ 232) สั้นกว่า MIN_SPAN ขยายรอบกลาง */
  const showRange = useCallback(
    (lo: number, hi: number) => {
      const s = Math.min(full, Math.max(Math.min(MIN_SPAN, full), hi - lo));
      const mid = (lo + hi) / 2,
        na = Math.max(0, Math.min(full - s, mid - s / 2));
      setView(s >= full - 0.01 ? [0, full] : [na, na + s]);
    },
    [full],
  );
  return { a, b, span, full, zoomed, setSpan, zoomBy, panTo, vz, setVz, vy, setVy, reset, showRange };
}
export type LineZoom = ReturnType<typeof useLineZoom>;
