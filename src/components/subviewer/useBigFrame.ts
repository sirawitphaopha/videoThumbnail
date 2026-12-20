/* ภาพจากหนังหลังซับที่ขยาย กับล้อเมาส์เลื่อนทีละก้าว (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import { useEffect, useRef, useState } from "react";
import { subApi, type SubImg } from "../../lib/api";
import { frameKeep, keepFrame } from "./simgKeep";

/** ภาพจากหนังตรงเวลาของซับ เป็นพื้นหลังของภาพเต็ม กับปุ่มเปิดปิดที่จำไว้ในเครื่อง · แยกจาก ImageView ตอนก้อนหลักยาวเกิน 200 บรรทัด (BUGS ข้อ 290 กฎแบ่งไฟล์ข้อ 173) */
/** ล้อเมาส์หมุนลงไปถัดไป หมุนขึ้นย้อนกลับ เว้นระยะ 250 ms ต่อครั้ง · แยกจาก ImageView (BUGS ข้อ 290) */
export function useWheelStep(step: (dir: number) => void) {
  const wheelAt = useRef(0);
  return (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 4) return;
    const now = performance.now();
    if (now - wheelAt.current < 250) return;
    wheelAt.current = now;
    step(e.deltaY > 0 ? 1 : -1);
  };
}

export function useBigFrame(big: SubImg | null, movie: string | undefined, d: number) {
  // จำนอกตัวดู ตามหนัง ภาพ ดีเลย์ (ข้อ 346.1 ⑤) · ภาพที่จำไว้ขึ้นทันทีตั้งแต่วาดครั้งแรก ไม่แวบพื้นตารางหมากรุก
  const keyOf = (n: number) => `${movie ?? ""}|${n}|${d}`;
  const src = big && movie ? frameKeep.get(keyOf(big.n)) : undefined;
  const bg = big && src ? { n: big.n, src } : null;
  /** ดึงภาพใหม่มาเก็บแล้ว วาดซ้ำให้หยิบไปใช้ */
  const [, setLoaded] = useState(0);
  // ปุ่มเปิดปิดภาพจากหนัง จำไว้ในเครื่อง (BUGS ข้อ 142 พี่กันขอ 16 พ.ย. 2569 "ขอปุ่มปิดภาพได้")
  const [frameOn, setFrameOn] = useState(() => {
    try {
      return localStorage.getItem("sv-frame") !== "0";
    } catch {
      return true;
    }
  });
  const toggleFrame = () =>
    setFrameOn((v) => {
      try {
        localStorage.setItem("sv-frame", v ? "0" : "1");
      } catch {
        /* ไม่มีที่เก็บก็ใช้ค่าในหน้า */
      }
      return !v;
    });
  useEffect(() => {
    if (!big || !movie || !frameOn) return;
    const k = keyOf(big.n);
    if (frameKeep.has(k)) return;
    let live = true;
    // กลางช่วงที่ซับขึ้น ไม่เกินครึ่งวินาทีจากเวลาเริ่ม (ซับบางภาพไม่มีเวลาจบ)
    const at = big.start + d + Math.min(0.5, big.end != null ? (big.end - big.start) / 2 : 0.2);
    subApi.frame(movie, at, 720).then(
      (got) => {
        keepFrame(k, got);
        if (live) setLoaded((v) => v + 1);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [big, movie, d, frameOn]); // eslint-disable-line react-hooks/exhaustive-deps
  return { bg, frameOn, toggleFrame };
}
