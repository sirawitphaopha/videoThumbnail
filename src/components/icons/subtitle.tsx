/* ไอคอนเส้นชุดเดิม หน้าแก้ซับ ตัวอักษร บรรทัด เฟรม เครื่องมือบนภาพ · หน้าต่าง ๆ เรียกผ่าน components/icons.tsx เท่านั้น */
import { type P, svg } from "./svg";

/* หน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 3 · BUGS ข้อ 109) · เส้นแบบเดียวกับไอคอนในปุ่มอื่น ไม่ลอกภาพของ Aegisub */
export const IbUndo_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </>,
  );
/** เอาติ๊กออกจากช่องที่เลือกอยู่ (ปุ่มยกเลิกช่องที่มีข้อมูลเดิมในหน้าต่างตรวจข้อมูล BUGS ข้อ 642) */
export const IbUncheck_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M8 12h8" />
    </>,
  );
export const IbRedo_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </>,
  );
export const IbBold_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.4,
    stroke,
    <>
      <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z" />
      <path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z" />
    </>,
  );
export const IbItalic_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M10 5h8M6 19h8M14 5l-4 14" />
    </>,
  );
export const IbUnderline_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M7 4v7a5 5 0 0 0 10 0V4" />
      <path d="M5 20h14" />
    </>,
  );
export const IbStrike_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M4 12h16" />
      <path d="M16.5 7A4.5 3 0 0 0 12 5C9.5 5 8 6.3 8 8c0 1.2.7 2.2 2 3" />
      <path d="M8 17a4.5 3 0 0 0 4 2c2.5 0 4-1.3 4-3 0-.7-.2-1.3-.6-1.8" />
    </>,
  );
/** เลือกฟอนต์กับขนาด (ปุ่ม fn) · ตัว T ใหญ่กับตัว T เล็ก */
export const IbFont_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M3 7V5h11v2M8.5 5v14M6.5 19h4" />
      <path d="M14 13v-1.5h7V13M17.5 11.5V19M16 19h3" />
    </>,
  );
export const IbDrop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 3c-3 4-6 7-6 10.5a6 6 0 0 0 12 0C18 10 15 7 12 3z" />
    </>,
  );
export const IbSplit_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 3v18" />
      <path d="M6 8l-4 4 4 4M18 8l4 4-4 4" />
    </>,
  );
export const IbMerge_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M3 12h18" />
      <path d="M8 7l4 5-4 5M16 7l-4 5 4 5" />
    </>,
  );
export const IbRevert_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
      <path d="M3 3v5h5" />
    </>,
  );
export const IbEraser_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M7 20h13" />
      <path d="m4.5 15.5 9.5-9.5 5 5-8.5 8.5H8z" />
      <path d="m9.5 10.5 5 5" />
    </>,
  );
/** ข้อความเดิมของบรรทัดก่อนแก้ (แสดงต้นฉบับ) */
export const IbOriginal_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <path d="M14 3v6h6" />
      <path d="M8 13h8M8 17h5" />
    </>,
  );
/** ถอยหนึ่งเฟรม (เส้นตั้งกับสามเหลี่ยมชี้ซ้าย) · หน้าแก้ซับ ขั้น 4 */
export const IbFramePrev_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M6 5v14" />
      <path d="M18 5.5v13L9.5 12z" />
    </>,
  );
/** เดินหนึ่งเฟรม */
export const IbFrameNext_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M18 5v14" />
      <path d="M6 5.5v13l8.5-6.5z" />
    </>,
  );
/** เมนูวิดีโอ (ฟิล์ม) */
export const IbFilm_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </>,
  );
/** ข้ามไปยังเฟรมหรือเวลา */
/** เลื่อนเวลา นาฬิกากับลูกศรไปข้างหน้า (แผนหน้าแก้ซับ ขั้น 6) */
export const IbShiftTime_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M15 5.6A7.5 7.5 0 1 0 15 18.4" />
      <path d="M9.5 8v4l2.5 1.5" />
      <path d="M16 12h6" />
      <path d="m19 9 3 3-3 3" />
    </>,
  );
/** ปรับเวลาทั้งไฟล์ ไม้กายสิทธิ์ */
export const IbWand_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M4 20 15 9" />
      <path d="m13.5 7.5 3 3" />
      <path d="M19 3v4M17 5h4" />
      <path d="M9 3v2M8 4h2" />
      <path d="M20 12v2M19 13h2" />
    </>,
  );
/** เมนูเครื่องมือ ประแจ (แผนหน้าแก้ซับ ขั้น 7) */
export const IbTools_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5a1.5 1.5 0 0 0 2.1 2.1l5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.6-.6-2.1z" />
    </>,
  );
/** เมนูบรรทัด แถวข้อความ */
export const IbRows_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h10" />
    </>,
  );
/** เลือกบรรทัด ช่องติ๊กกับแถว */
export const IbSelect_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="7" height="7" rx="1.5" />
      <path d="m5 7.5 1.5 1.5L9 6" />
      <path d="M14 7.5h7" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <path d="M14 17.5h7" />
    </>,
  );
export const IbJump_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M4 12h12" />
      <path d="m12 7 5 5-5 5" />
      <path d="M20 5v14" />
    </>,
  );
/** เครื่องมือกากบาทบนภาพ (BUGS ข้อ 111 แบบ Aegisub visual_standard) เส้นกากบาทเว้นกลางกับจุด */
export const IbCross_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 3v6M12 15v6M3 12h6M15 12h6" />
      <circle cx="12" cy="12" r="1" />
    </>,
  );
/** เครื่องมือลากจัดตำแหน่ง ลูกศรสี่ทิศ */
export const IbDrag_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 3v18M3 12h18" />
      <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </>,
  );
/** สลับ \move กับ \pos จุดตั้งต้นสี่เหลี่ยม ลูกศรไปจุดปลายวงกลม */
export const IbMovePos_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="14" width="6" height="6" rx="1" />
      <circle cx="18" cy="7" r="3" />
      <path d="M9 15 15 9" />
      <path d="M11 9h4v4" />
    </>,
  );
