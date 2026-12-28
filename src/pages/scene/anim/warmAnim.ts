/* โหลดโค้ดหน้าต่างทำภาพเคลื่อนไหวไว้ก่อน กดครั้งแรกจึงขึ้นทันที (BUGS ข้อ 1356) */
import { useEffect } from "react";
import { whenHandsOff } from "../../../lib/handsOff";

export const loadDialog = () => import("./AnimDialog");
/** on เปิดหน้าที่มีปุ่มนี้อยู่ */
export function useAnimWarm(on: boolean) {
  useEffect(() => (on ? whenHandsOff(100, () => void loadDialog().catch(() => {})) : undefined), [on]);
}
