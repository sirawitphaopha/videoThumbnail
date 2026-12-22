/* ไอคอนเส้นชุดเดิม ปุ่มทั่วไป ตัวเล่น เมนูซ้าย ทิศและขนาดปก · หน้าต่าง ๆ เรียกผ่าน components/icons.tsx เท่านั้น */
import { type P, svg } from "./svg";

export const IcCopy_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect width="14" height="14" x="8" y="8" rx="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </>,
  );
/** วางจากคลิปบอร์ด (BUGS ข้อ 31) */
export const IcPaste_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect width="8" height="4" x="8" y="2" rx="1" />
      <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
    </>,
  );
export const IcPalette_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <circle cx="13.5" cy="6.5" r=".5" />
      <circle cx="17.5" cy="10.5" r=".5" />
      <circle cx="8.5" cy="7.5" r=".5" />
      <circle cx="6.5" cy="12.5" r=".5" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </>,
  );
export const IbSwap_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M8 3 4 7l4 4" />
      <path d="M4 7h16" />
      <path d="m16 21 4-4-4-4" />
      <path d="M20 17H4" />
    </>,
  );
export const IbTrash_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </>,
  );
export const IbBack_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="m15 18-6-6 6-6" />
    </>,
  );
/** ลูกศรคู่ เลื่อนทีละปีในปฏิทิน */
export const IbYearBack_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="m11 17-5-5 5-5" />
      <path d="m18 17-5-5 5-5" />
    </>,
  );
export const IbYearNext_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="m6 17 5-5-5-5" />
      <path d="m13 17 5-5-5-5" />
    </>,
  );
export const IbNext_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="m9 18 6-6-6-6" />
    </>,
  );
export const IbStop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="5" y="5" width="14" height="14" rx="2" />
    </>,
  );
export const IbTick_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </>,
  );
export const IbPencil_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>,
  );
export const IbSave_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </>,
  );
export const IbPlay_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M7 4.5v15l12-7.5z" />
    </>,
  );
/** เมนูคลิกขวา (หัวข้อในหน้าตั้งค่า BUGS ข้อ 164.5) · เมาส์กับรายการ */
export const IcCtxMenu_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="3" y="3" width="8" height="12" rx="4" />
      <path d="M7 3v4" />
      <rect x="13" y="8" width="8" height="13" rx="2" />
      <path d="M15.5 12h3M15.5 15h3M15.5 18h3" />
    </>,
  );
/* ปุ่มเล่นแบบ Audacity ของหน้ากราฟเสียง (BUGS ข้อ 163.5) หยุดชั่วคราว ไปต้นไฟล์ ไปท้ายไฟล์ เล่นวน · เส้นแบบเดียวกับ IbPlay IbStop */
export const IbPause_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </>,
  );
export const IbToStart_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M6 5v14" />
      <path d="M19 5.5v13L9 12z" />
    </>,
  );
export const IbToEnd_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M18 5v14" />
      <path d="M5 5.5v13L15 12z" />
    </>,
  );
export const IbLoop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M17 2.5 20.5 6 17 9.5" />
      <path d="M3.5 11.5V10a4 4 0 0 1 4-4h13" />
      <path d="M7 21.5 3.5 18 7 14.5" />
      <path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13" />
    </>,
  );
export const IbTable_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18" />
      <path d="M9 10v10" />
      <path d="M15 10v10" />
    </>,
  );
export const IbEye_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  );
export const IbCrop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M6 2v14a2 2 0 0 0 2 2h14" />
      <path d="M18 22V8a2 2 0 0 0-2-2H2" />
    </>,
  );
export const IbRotL_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </>,
  );
export const IbRotR_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </>,
  );
export const IbFlip_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M12 3v18" />
      <path d="M8 7 3 17h5z" />
      <path d="m16 7 5 10h-5z" />
    </>,
  );
export const IcExpand_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.4,
    stroke,
    <>
      <path d="M15 3h6v6" />
      <path d="m21 3-7 7" />
      <path d="m3 21 7-7" />
      <path d="M9 21H3v-6" />
    </>,
  );
export const IcBrand = ({ size = 24 }: P) =>
  svg(
    size,
    2,
    "#e07a9f",
    <>
      <rect x="3" y="3" width="5" height="18" rx="1" />
      <rect x="10" y="3" width="5" height="18" rx="1" />
      <path d="M17.5 4.5l3.5 1-4 15.5-3.4-1" />
    </>,
  );
export const IcShelf_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 20h18M5 20V6h4v14M11 20V4h4v16M17 20l2-12 3 .6-2 11.4" />);
/** คลังหนังผู้ใหญ่ (ROADMAP ข้อ 20.8 · แยกจากชั้นวางหนังปกติ) */
export const IcAdult_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" />
    </>,
  );
export const IcPoster_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 15l3-3 2 2 3-3 2 2" />
      <circle cx="9" cy="8" r="1.5" />
    </>,
  );
export const IcCheck_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>,
  );
/** เสียงและซับ (มอคอัป docs/mockups/audio-merge.html ไอคอน mix) */
/** เทียบรูป สองกรอบมีเส้นแบ่งกลาง (BUGS ข้อ 406.1) */
export const IcCompare_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 5h7v14H3zM14 5h7v14h-7M12 2v20" />);
export const IcMix_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />);
/** กราฟเสียง (มอคอัป docs/mockups/audio-graph.html) */
export const IcGraph_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 12h2M7 7v10M11 4v16M15 8v8M19 10v4" />);
/** แดชบอร์ดนักแสดง วงกลมแบ่งส่วน (BUGS ข้อ 944.9) */
export const IcDash_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M12 3a9 9 0 1 0 9 9h-9V3ZM15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" />);
/** แท่งบิตเรตกับเส้นค่าเฉลี่ย หน้าบิตเรตวิดีโอ */
export const IcBitrate_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M4 20V13M8 20V9M12 20v-6M16 20V6M20 20v-9" />
      <path d="M3 11l5-3 4 3 4-5 5 3" strokeWidth={1.4} />
    </>,
  );
/** ตั้งค่า ฟันเฟือง 8 ซี่ แบบโปรแกรมทั่วไป (BUGS ข้อ 117 · เดิมวงกลมมีขีดรอบ ดูคล้ายดวงอาทิตย์) · วาดเอง ซี่ละสี่จุด รัศมีใน 7.1 นอก 9.6 */
export const IcSettings_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path
        strokeLinejoin="round"
        d="M18.86 10.16L21.48 10.50L21.48 13.50L18.86 13.84L18.15 15.55L19.77 17.64L17.64 19.77L15.55 18.15L13.84 18.86L13.50 21.48L10.50 21.48L10.16 18.86L8.45 18.15L6.36 19.77L4.23 17.64L5.85 15.55L5.14 13.84L2.52 13.50L2.52 10.50L5.14 10.16L5.85 8.45L4.23 6.36L6.36 4.23L8.45 5.85L10.16 5.14L10.50 2.52L13.50 2.52L13.84 5.14L15.55 5.85L17.64 4.23L19.77 6.36L18.15 8.45Z"
      />
      <circle cx="12" cy="12" r="3" />
    </>,
  );
export const IcCollapse_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="M15.5 9.5L13 12l2.5 2.5" />
    </>,
  );
/** ย่อและกางแผงด้านขวา (แผงสรุปหน้า MediaInfo · BUGS ข้อ 29) กรอบเดียวกับปุ่มย่อเมนูซ้าย เส้นแบ่งอยู่ฝั่งขวา */
export const IcSideHide_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
      <path d="M8.5 9.5L11 12l-2.5 2.5" />
    </>,
  );
export const IcSideShow_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
      <path d="M11 9.5L8.5 12l2.5 2.5" />
    </>,
  );
/** เปิดในเบราว์เซอร์จริงของเครื่อง กรอบกับลูกศรชี้ออกนอกกรอบ (หน้าต่างเว็บ AUDIT-2026-12-12 ข้อ 76) */
export const IcExternal_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.1,
    stroke,
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
    </>,
  );
export const IcLink_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1" />
      <path d="M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1" />
    </>,
  );
/* ปุ่มขนาดปกกับทิศปก · กรอบปกโตตามขนาด ตั้งกับนอนตามทิศจริง */
export const IcCoverS_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="8.5" y="7.5" width="7" height="9.5" rx="1" />);
export const IcCoverM_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="6.5" y="5" width="11" height="14.5" rx="1.2" />);
export const IcCoverL_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="4" y="2.5" width="16" height="19.5" rx="1.5" />);
export const IcTall_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="6.5" y="3" width="11" height="18" rx="1.5" />);
export const IcWide_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="3" y="6.5" width="18" height="11" rx="1.5" />);
/** ตัว の หัวข้อฟอนต์ในหน้าตั้งค่า ใช้ตัวเดียวทั้งสองชุดไอคอน (BUGS ข้อ 1034.1) */
export const IcFont = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M12.7 3.6C12.4 10.5 10 19 6.7 19 4.6 19 2.8 16.6 2.8 13.3 2.8 7.9 6.9 3.5 12.3 3.5S21.2 7.3 21.2 12c0 4.5-2.9 7.7-7.4 8.5" />
    </>,
  );
/** ตัว 文 หัวข้อพจนานุกรมคันจิในหน้าตั้งค่า เข้าคู่กับ の ของหัวข้อฟอนต์ (BUGS ข้อ 1037) */
export const IcKanji = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M12 3v3.6M3.5 7h17M16.8 7.2C15.3 13 11 17.8 4 20.6M7.2 7.2C8.7 13 13 17.8 20 20.6" />);
