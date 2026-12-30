/* เวลาที่ผ่านไปตั้งแต่เริ่ม เดินเองทุกครึ่งวินาที · ใช้ร่วมกันระหว่างหน้าต่างดึงข้อมูลกับหน้าต่างดึงปก (BUGS ข้อ 762) */
import { useEffect, useState } from "react";

/** วินาทีเดียว เช่น 12 */
export default function Elapsed({ t0 }: { t0: number }) {
  return <>{useSeconds(t0)}</>;
}

/** นาทีกับวินาที เช่น 1:05 */
export function ElapsedClock({ t0 }: { t0: number }) {
  return <>{clock(useSeconds(t0))}</>;
}

export const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

export function useSeconds(t0: number): number {
  const read = () => Math.max(0, Math.round((Date.now() - t0) / 1000));
  const [sec, setSec] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setSec(Math.max(0, Math.round((Date.now() - t0) / 1000))), 500);
    return () => clearInterval(t);
  }, [t0]);
  return sec;
}
