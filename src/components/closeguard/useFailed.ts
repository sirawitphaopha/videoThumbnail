/* ข้อผิดพลาดของหน้าต่างถามก่อนปิด จำว่าเป็นของการกดปิดครั้งไหน กดปิดครั้งใหม่แล้วของเก่าไม่ขึ้น (BUGS ข้อ 1069) */
import { useState } from "react";

export function useFailed(asked: number): [string | null, (why: string | null) => void] {
  const [bad, setBad] = useState<{ asked: number; why: string } | null>(null);
  return [bad?.asked === asked ? bad.why : null, (why) => setBad(why === null ? null : { asked, why })];
}
