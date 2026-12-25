/* ไอคอนของการติดท่ากับฉากเสร็จ (BUGS ข้อ 1230) */
import { ChartBarDecreasing, Droplets, ListOrdered } from "lucide-react";
import { make } from "./text";

/** หมุดฉากเสร็จ */
export const IcFinish = make(
  "M8 4c3 4 4.5 6 4.5 8.5a4.5 4.5 0 0 1-9 0C3.5 10 5 8 8 4zM16.5 11c2 2.7 3 4 3 5.7a3 3 0 0 1-6 0c0-1.7 1-3 3-5.7z",
  Droplets,
);
/** เรียงตามรายชื่อเดิม กับเรียงจากที่เจอบ่อย */
export const IcByList = make("M9 6h11M9 12h11M9 18h11M4 5v3M3.5 11h2l-2 3h2M3.5 17h2v3h-2", ListOrdered);
export const IcByMost = make("M4 3v18M7 5h13v3H7zM7 11h8v3H7zM7 17h4v3H7z", ChartBarDecreasing);
