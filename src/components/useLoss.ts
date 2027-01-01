/* บอกครั้งเดียวเมื่อของที่จำไว้อ่านได้ไม่ครบหรือต้องใช้ฉบับสำรอง ค้างจนกดปิด (BUGS ข้อ 1526) */
import { useEffect } from "react";
import { useToast } from "./Toasts";

export function useLoss(title: string, why: string | null, key: string) {
  const toast = useToast();
  useEffect(() => {
    if (why) toast({ kind: "warn", title, detail: why, key });
  }, [toast, title, why, key]);
}
