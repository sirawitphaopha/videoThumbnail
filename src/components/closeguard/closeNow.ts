/* ปิดโปรแกรมจริงหลังตอบหน้าต่างถามแล้ว · แยกจาก CloseGuard.tsx (BUGS ข้อ 1069) */
import { api } from "../../lib/api";

/** รุ่นทดสอบ ตัวตรวจตั้ง window.__closeDry ให้ไม่ปิดจริง จดไว้ที่ window.__closedDry แทน · ตัวจริงไม่มีทางนี้ */
export function closeNow() {
  const w = window as unknown as { __closeDry?: boolean; __closedDry?: boolean };
  if (import.meta.env.DEV && w.__closeDry) {
    w.__closedDry = true;
    return;
  }
  void api.forceClose();
}
