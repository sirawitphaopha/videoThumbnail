/* จอใหญ่ไหม ใช้ย้ายปุ่มขึ้นแถบบนที่มีที่ว่าง (BUGS ข้อ 1404.1) เลขเดียวกับช่องกรองปกใน jav-shelf.css */
import { useSyncExternalStore } from "react";

const WIDE = matchMedia("(min-width: 2480px)");
const watch = (on: () => void) => {
  WIDE.addEventListener("change", on);
  return () => WIDE.removeEventListener("change", on);
};
export const useWide = () => useSyncExternalStore(watch, () => WIDE.matches);
