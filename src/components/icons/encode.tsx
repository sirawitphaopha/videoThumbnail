/* ไอคอนเมนูของระบบ encode กับฉาก (BUGS ข้อ 1065) สลับตามชุดไอคอนที่เลือกแบบเดียวกับไอคอนกลางใน icons.tsx */
import { FileVideoCamera, Film, Scissors } from "lucide-react";
import { make } from "./text";

export const IcEncode = make("M14 2H6v20h12V6zM14 2v4h4M10 12v5l4-2.5z", FileVideoCamera);
export const IcScene = make(
  "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.2 8.2L20 20M8.2 15.8L20 4M13 13l-1-1",
  Scissors,
);
export const IcFilmRoll = make("M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M7 12h10", Film);
