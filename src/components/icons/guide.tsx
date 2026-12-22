/* ไอคอนของคู่มือ MediaInfo ตัวเมนู กับหมวดที่ยังไม่มีไอคอนในโปรแกรม (BUGS ข้อ 1038.3 1038.5) */
import { BookOpen, Cpu, Tag, Users } from "lucide-react";
import { make } from "./text";

export const IcGuide = make(
  "M12 7v13M12 7c-2-2-5-2.5-9-2.5v13c4 0 7 .5 9 2.5 2-2 5-2.5 9-2.5v-13c-4 0-7 .5-9 2.5z",
  BookOpen,
);
/** ตัวเข้ารหัส x264 x265 */
export const IcCodec = make(
  "M6 6h12v12H6zM10 10h4v4h-4zM9 6V3M15 6V3M9 21v-3M15 21v-3M6 9H3M6 15H3M21 9h-3M21 15h-3",
  Cpu,
);
/** ชื่อเรื่องและเพลง */
export const IcTag = make("M3 4h9l9 9-8 8-10-9zM7.5 8.5h.01", Tag);
/** ผู้สร้างและบริษัท */
export const IcPeople = make(
  "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18.5 14.5c2 .8 3 2.7 3 5.5",
  Users,
);
