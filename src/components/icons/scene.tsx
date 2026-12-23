/* ไอคอนของหน้าฉาก (BUGS ข้อ 1112) สลับตามชุดไอคอนที่เลือกแบบเดียวกับไอคอนกลางใน icons.tsx
   วงเล็บเริ่มกับจบฉากใช้ร่วมกับหน้าดูหนัง อยู่ watch.tsx */
import {
  FileX2,
  ImagePlus,
  Magnet,
  NotebookPen,
  PersonStanding,
  RectangleHorizontal,
  SquareSplitHorizontal,
  VolumeX,
} from "lucide-react";
import { make } from "./text";

/** ซูมเห็นทั้งเรื่อง กับเห็นทีละเฟรม */
export const IcWhole = make("M3 7h18v10H3z", RectangleHorizontal);
export const IcSingle = make("M3 6h18v12H3zM12 3v18", SquareSplitHorizontal);
/** ปลายฉากดูดเข้าของใกล้ ๆ */
export const IcSnap = make("M5 4v7a7 7 0 0 0 14 0V4h-4v7a3 3 0 0 1-6 0V4zM5 8h4M15 8h4", Magnet);
/** ใช้เฟรมนี้เป็นหน้าปก */
export const IcCoverHere = make("M3 5h12M3 5v14h18v-9M3 16l5-5 4 4 3-3 6 5M19 2v6M16 5h6", ImagePlus);
export const IcNote = make("M6 3h12v18H6zM3 7h4M3 12h4M3 17h4M10 8h5M10 12h5", NotebookPen);
export const IcPose = make(
  "M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 9.5c4 1.4 10 1.4 14 0M12 10.5V15M9 21.5l3-6.5 3 6.5",
  PersonStanding,
);
export const IcNoSound = make("M11 5L6 9H3v6h3l5 4zM16 9l5 6M21 9l-5 6", VolumeX);
/** หาไฟล์หนังไม่เจอ */
export const IcLost = make("M14 3H6v18h12V7zM14 3v4h4M9.5 11.5l5 5M14.5 11.5l-5 5", FileX2);
