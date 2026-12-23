/* ฟังก์ชันชิ้นเดิมตลอดที่เรียกตัวล่าสุด ส่งให้ชิ้นที่เป็น memo แล้วไม่ถูกวาดใหม่ทุกครั้งที่หน้าขยับ (BUGS ข้อ 1112) */
import { useCallback, useRef } from "react";

export function useSame<A extends unknown[]>(f: (...args: A) => void) {
  const live = useRef(f);
  // oxlint-disable-next-line react/refs -- เรียกตอนกดเท่านั้น
  live.current = f;
  return useCallback((...args: A) => live.current(...args), []);
}
