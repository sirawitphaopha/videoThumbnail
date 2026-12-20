/* ไอคอนเส้นชุดเดิม ไฟล์ ค้นหา แถบชื่อหน้าต่าง ดูหนัง คลังภาพ ตัวกรอง · หน้าต่าง ๆ เรียกผ่าน components/icons.tsx เท่านั้น */
import { type P, svg } from "./svg";

/** เมนู MediaInfo (BUGS ข้อ 54) ตัว i ในวงกลม แบบปุ่มข้อมูลไฟล์ */
export const IcInfo_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.6v.4" />
    </>,
  );
/** แยกออกจากหนัง (BUGS ข้อ 35) ลูกศรออกจากกล่อง */
export const IcExtract_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5" />
      <path d="M12 15V3M7 8l5-5 5 5" />
    </>,
  );
/** ลูกศรลงถาด ดึงข้อมูลจากเว็บลงเครื่อง (BUGS ข้อ 584.6 แทนแว่นขยาย) */
export const IcDownload_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5" />
      <path d="M12 3v12M7 10l5 5 5-5" />
    </>,
  );
export const IcFile_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M6 3h8l5 5v13H6z" />
      <path d="M14 3v5h5" />
    </>,
  );
export const IcUnknown_C = ({ size = 15, stroke = "currentColor", width = 2.2 }: P) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={stroke}
    strokeWidth={width}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M9 9a3 3 0 1 1 4.2 2.8c-.8.4-1.2 1-1.2 1.9M12 17.5v.01" />
  </svg>
);
export const IcPlus_C = ({ size = 15, stroke = "currentColor", width = 2.4 }: P) =>
  svg(size, width, stroke, <path d="M12 5v14M5 12h14" />);
export const IcFolder_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />);
/** เข้าโปรแกรม ประตูกับลูกศรชี้เข้า (ปุ่มข้างเลือกโฟลเดอร์ในหน้าแรก · BUGS ข้อ 617.1) */
export const IcLogin_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4" />
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
    </>,
  );
/** ปฏิทิน ช่องวันวางขาย (BUGS ข้อ 630) */
export const IcCalendar_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>,
  );
/** ซับไตเติล จอมีบรรทัดซับสองบรรทัดด้านล่าง เมนูซับไตเติล (BUGS ข้อ 101) */
export const IcSubtitle_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 12h4M13 12h4M7 15.5h7M16 15.5h1" />
    </>,
  );
/** นาฬิกา ปุ่มไว้ทีหลัง (พี่กันสั่ง 13 พ.ย. 2569 "ใส่ icon") */
export const IcClock_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>,
  );
export const IcSearch_C = ({ size = 16, stroke = "currentColor", width = 2.5 }: P) =>
  svg(
    size,
    width,
    stroke,
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>,
  );
export const IcChevronDown_C = ({ size = 16, stroke = "#b07a90" }: P) =>
  svg(size, 2.5, stroke, <path d="M6 9l6 6 6-6" />);
export const IcRefresh_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.5,
    stroke,
    <>
      <path d="M4 4v6h6M20 20v-6h-6" />
      <path d="M20 10a8 8 0 00-14-4L4 10M4 14a8 8 0 0014 4l2-4" />
    </>,
  );
/** แป้นพิมพ์ หัวข้อคีย์ลัดในหน้าตั้งค่า (BUGS ข้อ 162.3) */
export const IcKeyboard_C = ({ size = 16, stroke = "currentColor", width = 2 }: P) =>
  svg(
    size,
    width,
    stroke,
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M8 14h8" />
    </>,
  );
export const IcClose_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <path d="M6 6l12 12M18 6L6 18" />);
/** หยุดงานที่กำลังทำ ปุ่มหยุดดึงข้อมูลหลายเรื่อง (BUGS ข้อ 580.4) */
export const IcStop_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="6" y="6" width="12" height="12" rx="2" />);
/** ขึ้นบนสุด กับ ลงล่างสุด ปุ่มลอยของกล่องที่เลื่อนยาว (BUGS ข้อ 236.10.1) */
export const IcToTop_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <path d="M5 4h14M7 13l5-5 5 5M12 8v12" />);
export const IcToBottom_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <path d="M5 20h14M7 11l5 5 5-5M12 16V4" />);

/* ปุ่มของแถบชื่อ ขนาด 10 ตามต้นแบบ · เส้นใช้สีของปุ่ม จะได้เปลี่ยนตามตอนชี้ */
export const TbMin = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <path d="M0 5h10" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);
export const TbMax = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <rect x=".6" y=".6" width="8.8" height="8.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);
export const TbRestore = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <rect x=".6" y="2.6" width="6.8" height="6.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M2.6 2.6V.6h6.8v6.8H7.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);
export const TbClose = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

/** เมนูดูหนัง จอกับปุ่มเล่น (BUGS ข้อ 170) */
export const IcWatch_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M10 8l5 2.5-5 2.5z" fill={stroke} />
      <path d="M8 21h8" />
    </>,
  );
/** เมนูเฟรม ภาพสามช่องเรียงกันแบบแถบฟิล์ม (BUGS ข้อ 170) */
export const IcFrames_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="2.5" y="6" width="5.5" height="12" rx="1" />
      <rect x="9.25" y="6" width="5.5" height="12" rx="1" />
      <rect x="16" y="6" width="5.5" height="12" rx="1" />
      <path d="M2.5 3.5h19M2.5 20.5h19" strokeWidth={1.4} />
    </>,
  );
/** เมนูคลังภาพ ภาพซ้อนสองใบมีภูเขากับดวงอาทิตย์ (BUGS ข้อ 191 · มอคอัป docs/mockups/gallery-pick.html) */
export const IcGallery_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <rect x="2.5" y="6.5" width="15" height="12" rx="1.5" />
      <path d="M6.5 3.5h13a2 2 0 0 1 2 2v10" />
      <path d="M5.5 16l3.5-3.5 2.5 2.5 2-2 2.5 2.5" />
      <circle cx="7.5" cy="10" r="1.2" />
    </>,
  );
/** หัวใจของเฟรมที่ชอบ · fill เติมสีเมื่อกดแล้ว (BUGS ข้อ 170) */
/** สีหัวใจที่กดแล้ว สีเดียวกับป้ายหัวใจบนชั้นวาง (BUGS ข้อ 188.1 "กดแล้วหัวใจสีชมพู") */
export const LIKE_PINK = "#c2304f";
export const IcLike_C = ({ size = 16, stroke = "currentColor", fill = false }: P & { fill?: boolean }) =>
  svg(
    size,
    2,
    stroke,
    <path
      d="M12 20s-7.5-4.6-9.2-9.1C1.7 7.8 3.6 5 6.6 5c2.1 0 3.9 1.1 5.4 3 1.5-1.9 3.3-3 5.4-3 3 0 4.9 2.8 3.8 5.9C19.5 15.4 12 20 12 20z"
      fill={fill ? stroke : "none"}
      strokeLinejoin="round"
    />,
  );
/** โหมดเลือกช่วงบนเส้นเวลา วงเล็บเหลี่ยมสองข้าง (BUGS ข้อ 170) */
export const IbRange_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(
    size,
    2.2,
    stroke,
    <>
      <path d="M8 5H5v14h3M16 5h3v14h-3" />
      <path d="M9 12h6" strokeWidth={1.6} />
    </>,
  );

/** ตัวกรอง กรวย (BUGS ข้อ 208 ปุ่มเลือกส่วนที่นับ) */
export const IcFilter_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 5h18l-7 8.5V19l-4 2v-7.5L3 5z" strokeLinejoin="round" />);
/** ชั้นซ้อน (BUGS ข้อ 208 กราฟซ้อนตามกลุ่ม) */
export const IcLayers_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M12 3l9 5-9 5-9-5 9-5z" strokeLinejoin="round" />
      <path d="M3 13l9 5 9-5" strokeLinejoin="round" />
    </>,
  );
/** บรรทัดข้อความ (BUGS ข้อ 208 กราฟซ้อนตามชนิดบรรทัด) */
export const IcLines_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M4 6h16M4 12h11M4 18h14" strokeLinecap="round" />);
