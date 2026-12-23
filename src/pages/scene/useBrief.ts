/* ค่าที่อยู่ครู่หนึ่งแล้วหายเอง ใช้กับแถบเลิกทำหลังลบฉาก (BUGS ข้อ 1112) */
import { useEffect, useState } from "react";

export function useBrief<T>(ms: number) {
  const [value, set] = useState<T | null>(null);
  useEffect(() => {
    if (value === null) return;
    const id = setTimeout(() => set(null), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return [value, set] as const;
}
