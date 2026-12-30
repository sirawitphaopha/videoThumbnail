/* รายการที่ของข้างในเหมือนเดิมทุกชิ้น ใช้ก้อนเดิม งานที่คิดจากรายการนั้นไม่ต้องคิดใหม่ (BUGS ข้อ 1424.2) */
import { useState } from "react";

export function useSame<T>(list: T[]): T[] {
  const [kept, setKept] = useState(list);
  const same = kept === list || (kept.length === list.length && kept.every((x, i) => x === list[i]));
  if (!same) setKept(list);
  return same ? kept : list;
}
