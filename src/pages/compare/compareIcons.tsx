/* ไอคอนของหน้าเทียบเฟรม (แผน encode ชั้น 4.1) สลับตามชุดไอคอนที่เลือกแบบเดียวกับไอคอนกลางใน components/icons.tsx
   เฉพาะเรื่องที่ชุดกลางกับชุดของ encode ยังไม่มี */
import { Columns2, Diff, GalleryVerticalEnd, LayoutGrid, Pin, SeparatorVertical, Wind } from "lucide-react";
import { make } from "../../components/icons/text";

/** ทีละภาพ กดแล้วสลับที่จุดเดิม */
export const IcFlip = make("M3 10h18v11H3zM5 6h14M8 2.5h8", GalleryVerticalEnd);
export const IcBeside = make("M3 4h18v16H3zM12 4v16", Columns2);
export const IcWipe = make("M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4", SeparatorVertical);
/** จุดที่ต่างจากต้นฉบับ */
export const IcDiff = make("M12 4v10M7 9h10M7 20h10", Diff);
/** เกลี่ยพิกเซลตอนขยาย */
export const IcPixels = make("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", LayoutGrid);
/** จำการจับคู่นี้ไว้ */
export const IcKeep = make("M9 3h6l-1 7 4 4H6l4-4zM12 14v7", Pin);
/** ฉากที่ภาพเคลื่อนไหวเร็ว */
export const IcFast = make("M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5", Wind);
