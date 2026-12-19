/* ไอคอนทุกตัวของโปรแกรม วาดเป็น SVG ในไฟล์ ไม่ใช้ตัวอักษรพิเศษ (web-craft 6 · form-input ⑤)
   เส้นทั้งหมดยกจากหน้าตาต้นแบบ docs/mockups/poster-shelf.html
   ไอคอนเป็นของประดับ ใส่ aria-hidden เสมอ ชื่อปุ่มอยู่ที่ตัวปุ่ม */
import { useIconSet } from "../lib/iconSet";
import { type LucideIcon, AlignEndVertical, AlignStartVertical, ArrowDownToLine, ArrowLeftRight, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, AudioWaveform, Bold, Brackets, Calendar, Captions, ChartColumn, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, ClipboardPaste, Clock, Code, Combine, Copy, CornerDownRight, Crop, Crosshair, Download, Ellipsis, Eraser, ExternalLink, Eye, EyeOff, File, FileImage, Film, FlipHorizontal2, Folder, Funnel, GitCompare, Grid2x2, Grid3x3, GripVertical, Heart, History, Image, Images, Info, Italic, Keyboard, Languages, Layers, LibraryBig, Link, ListVideo, LogIn, Maximize2, Merge, Minimize2, MousePointerClick, Move, PackageOpen, Paintbrush, Palette, PanelLeftClose, PanelLeftOpen, Pause, Pencil, Pipette, Play, Plus, RectangleHorizontal, RectangleVertical, Redo2, RefreshCw, Repeat, RotateCcw, RotateCw, Rows3, Scaling, ScanEye, Scissors, Search, Settings, ShieldCheck, SkipBack, SkipForward, SlidersHorizontal, Split, Square, SquareDashedMousePointer, SquareMinus, StepBack, StepForward, Strikethrough, Table, Tags, Timer, Trash2, Type, Underline, Undo2, WandSparkles, Wrench, X, ZoomIn, ZoomOut } from "lucide-react";
type P = { size?: number; stroke?: string; width?: number };
const svg = (size: number, w: number, stroke: string, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={w} aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const IcCopy_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect width="14" height="14" x="8" y="8" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>);
/** วางจากคลิปบอร์ด (BUGS ข้อ 31) */
const IcPaste_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect width="8" height="4" x="8" y="2" rx="1" /><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" /></>);
const IcPalette_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><circle cx="13.5" cy="6.5" r=".5" /><circle cx="17.5" cy="10.5" r=".5" /><circle cx="8.5" cy="7.5" r=".5" /><circle cx="6.5" cy="12.5" r=".5" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" /></>);
const IbSwap_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M8 3 4 7l4 4" /><path d="M4 7h16" /><path d="m16 21 4-4-4-4" /><path d="M20 17H4" /></>);
const IbTrash_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>);
const IbBack_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="m15 18-6-6 6-6" /></>);
const IbNext_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="m9 18 6-6-6-6" /></>);
const IbStop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="5" y="5" width="14" height="14" rx="2" /></>);
const IbTick_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M5 12.5l4.5 4.5L19 7.5" /></>);
const IbPencil_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>);
const IbSave_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>);
const IbPlay_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M7 4.5v15l12-7.5z" /></>);
/** เมนูคลิกขวา (หัวข้อในหน้าตั้งค่า BUGS ข้อ 164.5) · เมาส์กับรายการ */
const IcCtxMenu_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="3" y="3" width="8" height="12" rx="4" /><path d="M7 3v4" /><rect x="13" y="8" width="8" height="13" rx="2" /><path d="M15.5 12h3M15.5 15h3M15.5 18h3" /></>);
/* ปุ่มเล่นแบบ Audacity ของหน้ากราฟเสียง (BUGS ข้อ 163.5) หยุดชั่วคราว ไปต้นไฟล์ ไปท้ายไฟล์ เล่นวน · เส้นแบบเดียวกับ IbPlay IbStop */
const IbPause_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></>);
const IbToStart_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M6 5v14" /><path d="M19 5.5v13L9 12z" /></>);
const IbToEnd_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M18 5v14" /><path d="M5 5.5v13L15 12z" /></>);
const IbLoop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M17 2.5 20.5 6 17 9.5" /><path d="M3.5 11.5V10a4 4 0 0 1 4-4h13" /><path d="M7 21.5 3.5 18 7 14.5" /><path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13" /></>);
const IbTable_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18" /><path d="M9 10v10" /><path d="M15 10v10" /></>);
const IbEye_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>);
const IbCrop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></>);
const IbRotL_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></>);
const IbRotR_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /></>);
const IbFlip_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 3v18" /><path d="M8 7 3 17h5z" /><path d="m16 7 5 10h-5z" /></>);
const IcExpand_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <><path d="M15 3h6v6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" /><path d="M9 21H3v-6" /></>);
export const IcBrand = ({ size = 24 }: P) =>
  svg(size, 2, "#e07a9f", <><rect x="3" y="3" width="5" height="18" rx="1" /><rect x="10" y="3" width="5" height="18" rx="1" /><path d="M17.5 4.5l3.5 1-4 15.5-3.4-1" /></>);
const IcShelf_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 20h18M5 20V6h4v14M11 20V4h4v16M17 20l2-12 3 .6-2 11.4" />);
/** คลังหนังผู้ใหญ่ (ROADMAP ข้อ 20.8 · แยกจากชั้นวางหนังปกติ) */
const IcAdult_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></>);
const IcPoster_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 15l3-3 2 2 3-3 2 2" /><circle cx="9" cy="8" r="1.5" /></>);
const IcCheck_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>);
/** เสียงและซับ (มอคอัป docs/mockups/audio-merge.html ไอคอน mix) */
/** เทียบรูป สองกรอบมีเส้นแบ่งกลาง (BUGS ข้อ 406.1) */
const IcCompare_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 5h7v14H3zM14 5h7v14h-7M12 2v20" />);
const IcMix_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />);
/** กราฟเสียง (มอคอัป docs/mockups/audio-graph.html) */
const IcGraph_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 12h2M7 7v10M11 4v16M15 8v8M19 10v4" />);
/** แท่งบิตเรตกับเส้นค่าเฉลี่ย หน้าบิตเรตวิดีโอ */
const IcBitrate_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M4 20V13M8 20V9M12 20v-6M16 20V6M20 20v-9" /><path d="M3 11l5-3 4 3 4-5 5 3" strokeWidth={1.4} /></>);
/** ตั้งค่า ฟันเฟือง 8 ซี่ แบบโปรแกรมทั่วไป (BUGS ข้อ 117 · เดิมวงกลมมีขีดรอบ ดูคล้ายดวงอาทิตย์) · วาดเอง ซี่ละสี่จุด รัศมีใน 7.1 นอก 9.6 */
const IcSettings_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path strokeLinejoin="round" d="M18.86 10.16L21.48 10.50L21.48 13.50L18.86 13.84L18.15 15.55L19.77 17.64L17.64 19.77L15.55 18.15L13.84 18.86L13.50 21.48L10.50 21.48L10.16 18.86L8.45 18.15L6.36 19.77L4.23 17.64L5.85 15.55L5.14 13.84L2.52 13.50L2.52 10.50L5.14 10.16L5.85 8.45L4.23 6.36L6.36 4.23L8.45 5.85L10.16 5.14L10.50 2.52L13.50 2.52L13.84 5.14L15.55 5.85L17.64 4.23L19.77 6.36L18.15 8.45Z" /><circle cx="12" cy="12" r="3" /></>);
const IcCollapse_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /><path d="M15.5 9.5L13 12l2.5 2.5" /></>);
/** ย่อและกางแผงด้านขวา (แผงสรุปหน้า MediaInfo · BUGS ข้อ 29) กรอบเดียวกับปุ่มย่อเมนูซ้าย เส้นแบ่งอยู่ฝั่งขวา */
const IcSideHide_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /><path d="M8.5 9.5L11 12l-2.5 2.5" /></>);
const IcSideShow_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /><path d="M11 9.5L8.5 12l2.5 2.5" /></>);
/** เปิดในเบราว์เซอร์จริงของเครื่อง กรอบกับลูกศรชี้ออกนอกกรอบ (หน้าต่างเว็บ AUDIT-2026-12-12 ข้อ 76) */
const IcExternal_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(size, 2.1, stroke, <><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" /></>);
const IcLink_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1" /><path d="M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1" /></>);
/* ปุ่มขนาดปกกับทิศปก · กรอบปกโตตามขนาด ตั้งกับนอนตามทิศจริง */
const IcCoverS_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="8.5" y="7.5" width="7" height="9.5" rx="1" />);
const IcCoverM_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="6.5" y="5" width="11" height="14.5" rx="1.2" />);
const IcCoverL_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="4" y="2.5" width="16" height="19.5" rx="1.5" />);
const IcTall_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="6.5" y="3" width="11" height="18" rx="1.5" />);
const IcWide_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="3" y="6.5" width="18" height="11" rx="1.5" />);
/** เมนู MediaInfo (BUGS ข้อ 54) ตัว i ในวงกลม แบบปุ่มข้อมูลไฟล์ */
const IcInfo_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.6v.4" /></>);
/** แยกออกจากหนัง (BUGS ข้อ 35) ลูกศรออกจากกล่อง */
const IcExtract_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5" /><path d="M12 15V3M7 8l5-5 5 5" /></>);
/** ลูกศรลงถาด ดึงข้อมูลจากเว็บลงเครื่อง (BUGS ข้อ 584.6 แทนแว่นขยาย) */
const IcDownload_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5" /><path d="M12 3v12M7 10l5 5 5-5" /></>);
const IcFile_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M6 3h8l5 5v13H6z" /><path d="M14 3v5h5" /></>);
const IcPlus_C = ({ size = 15, stroke = "currentColor", width = 2.4 }: P) =>
  svg(size, width, stroke, <path d="M12 5v14M5 12h14" />);
const IcFolder_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />);
/** เข้าโปรแกรม ประตูกับลูกศรชี้เข้า (ปุ่มข้างเลือกโฟลเดอร์ในหน้าแรก · BUGS ข้อ 617.1) */
const IcLogin_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4" /><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /></>);
/** ปฏิทิน ช่องวันวางขาย (BUGS ข้อ 630) */
const IcCalendar_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>);
/** ซับไตเติล จอมีบรรทัดซับสองบรรทัดด้านล่าง เมนูซับไตเติล (BUGS ข้อ 101) */
const IcSubtitle_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 12h4M13 12h4M7 15.5h7M16 15.5h1" /></>);
/** นาฬิกา ปุ่มไว้ทีหลัง (พี่กันสั่ง 13 พ.ย. 2569 "ใส่ icon") */
const IcClock_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
const IcSearch_C = ({ size = 16, stroke = "currentColor", width = 2.5 }: P) =>
  svg(size, width, stroke, <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>);
const IcChevronDown_C = ({ size = 16, stroke = "#b07a90" }: P) =>
  svg(size, 2.5, stroke, <path d="M6 9l6 6 6-6" />);
const IcRefresh_C = ({ size = 16, stroke = "currentColor" }: P) =>
  svg(size, 2.5, stroke, <><path d="M4 4v6h6M20 20v-6h-6" /><path d="M20 10a8 8 0 00-14-4L4 10M4 14a8 8 0 0014 4l2-4" /></>);
/** แป้นพิมพ์ หัวข้อคีย์ลัดในหน้าตั้งค่า (BUGS ข้อ 162.3) */
const IcKeyboard_C = ({ size = 16, stroke = "currentColor", width = 2 }: P) =>
  svg(size, width, stroke, <><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M8 14h8" /></>);
const IcClose_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <path d="M6 6l12 12M18 6L6 18" />);
/** หยุดงานที่กำลังทำ ปุ่มหยุดดึงข้อมูลหลายเรื่อง (BUGS ข้อ 580.4) */
const IcStop_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <rect x="6" y="6" width="12" height="12" rx="2" />);
/** ขึ้นบนสุด กับ ลงล่างสุด ปุ่มลอยของกล่องที่เลื่อนยาว (BUGS ข้อ 236.10.1) */
const IcToTop_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <path d="M5 4h14M7 13l5-5 5 5M12 8v12" />);
const IcToBottom_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <path d="M5 20h14M7 11l5 5 5-5M12 16V4" />);

/* ปุ่มของแถบชื่อ ขนาด 10 ตามต้นแบบ · เส้นใช้สีของปุ่ม จะได้เปลี่ยนตามตอนชี้ */
export const TbMin = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5h10" stroke="currentColor" strokeWidth="1.2" /></svg>
);
export const TbMax = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x=".6" y=".6" width="8.8" height="8.8" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
);
export const TbRestore = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <rect x=".6" y="2.6" width="6.8" height="6.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M2.6 2.6V.6h6.8v6.8H7.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);
export const TbClose = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10" stroke="currentColor" strokeWidth="1.2" /></svg>
);

/* หน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 3 · BUGS ข้อ 109) · เส้นแบบเดียวกับไอคอนในปุ่มอื่น ไม่ลอกภาพของ Aegisub */
const IbUndo_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>);
/** เอาติ๊กออกจากช่องที่เลือกอยู่ (ปุ่มยกเลิกช่องที่มีข้อมูลเดิมในหน้าต่างตรวจข้อมูล BUGS ข้อ 642) */
const IbUncheck_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M8 12h8" /></>);
const IbRedo_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></>);
const IbBold_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.4, stroke, <><path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z" /><path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z" /></>);
const IbItalic_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M10 5h8M6 19h8M14 5l-4 14" /></>);
const IbUnderline_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M7 4v7a5 5 0 0 0 10 0V4" /><path d="M5 20h14" /></>);
const IbStrike_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M4 12h16" /><path d="M16.5 7A4.5 3 0 0 0 12 5C9.5 5 8 6.3 8 8c0 1.2.7 2.2 2 3" /><path d="M8 17a4.5 3 0 0 0 4 2c2.5 0 4-1.3 4-3 0-.7-.2-1.3-.6-1.8" /></>);
/** เลือกฟอนต์กับขนาด (ปุ่ม fn) · ตัว T ใหญ่กับตัว T เล็ก */
const IbFont_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M3 7V5h11v2M8.5 5v14M6.5 19h4" /><path d="M14 13v-1.5h7V13M17.5 11.5V19M16 19h3" /></>);
const IbDrop_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 3c-3 4-6 7-6 10.5a6 6 0 0 0 12 0C18 10 15 7 12 3z" /></>);
const IbSplit_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 3v18" /><path d="M6 8l-4 4 4 4M18 8l4 4-4 4" /></>);
const IbMerge_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M3 12h18" /><path d="M8 7l4 5-4 5M16 7l-4 5 4 5" /></>);
const IbRevert_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5" /></>);
const IbEraser_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M7 20h13" /><path d="m4.5 15.5 9.5-9.5 5 5-8.5 8.5H8z" /><path d="m9.5 10.5 5 5" /></>);
/** ข้อความเดิมของบรรทัดก่อนแก้ (แสดงต้นฉบับ) */
const IbOriginal_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /><path d="M8 13h8M8 17h5" /></>);
/** ถอยหนึ่งเฟรม (เส้นตั้งกับสามเหลี่ยมชี้ซ้าย) · หน้าแก้ซับ ขั้น 4 */
const IbFramePrev_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M6 5v14" /><path d="M18 5.5v13L9.5 12z" /></>);
/** เดินหนึ่งเฟรม */
const IbFrameNext_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M18 5v14" /><path d="M6 5.5v13l8.5-6.5z" /></>);
/** เมนูวิดีโอ (ฟิล์ม) */
const IbFilm_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></>);
/** ข้ามไปยังเฟรมหรือเวลา */
/** เลื่อนเวลา นาฬิกากับลูกศรไปข้างหน้า (แผนหน้าแก้ซับ ขั้น 6) */
const IbShiftTime_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M15 5.6A7.5 7.5 0 1 0 15 18.4" /><path d="M9.5 8v4l2.5 1.5" /><path d="M16 12h6" /><path d="m19 9 3 3-3 3" /></>);
/** ปรับเวลาทั้งไฟล์ ไม้กายสิทธิ์ */
const IbWand_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M4 20 15 9" /><path d="m13.5 7.5 3 3" /><path d="M19 3v4M17 5h4" /><path d="M9 3v2M8 4h2" /><path d="M20 12v2M19 13h2" /></>);
/** เมนูเครื่องมือ ประแจ (แผนหน้าแก้ซับ ขั้น 7) */
const IbTools_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5a1.5 1.5 0 0 0 2.1 2.1l5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.6-.6-2.1z" /></>);
/** เมนูบรรทัด แถวข้อความ */
const IbRows_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h10" /></>);
/** เลือกบรรทัด ช่องติ๊กกับแถว */
const IbSelect_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="7" height="7" rx="1.5" /><path d="m5 7.5 1.5 1.5L9 6" /><path d="M14 7.5h7" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 17.5h7" /></>);
const IbJump_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M4 12h12" /><path d="m12 7 5 5-5 5" /><path d="M20 5v14" /></>);
/** เครื่องมือกากบาทบนภาพ (BUGS ข้อ 111 แบบ Aegisub visual_standard) เส้นกากบาทเว้นกลางกับจุด */
const IbCross_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 3v6M12 15v6M3 12h6M15 12h6" /><circle cx="12" cy="12" r="1" /></>);
/** เครื่องมือลากจัดตำแหน่ง ลูกศรสี่ทิศ */
const IbDrag_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M12 3v18M3 12h18" /><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></>);
/** สลับ \move กับ \pos จุดตั้งต้นสี่เหลี่ยม ลูกศรไปจุดปลายวงกลม */
const IbMovePos_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="14" width="6" height="6" rx="1" /><circle cx="18" cy="7" r="3" /><path d="M9 15 15 9" /><path d="M11 9h4v4" /></>);
/* แถบปุ่มหลักกับแถบใต้ภาพของหน้าแก้ซับ (BUGS ข้อ 113 แบบ default_toolbar.json ของ Aegisub) */
/** ซูมภาพเข้า แว่นขยายบวก */
const IbZoomIn_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /><path d="M7.5 10.5h6M10.5 7.5v6" /></>);
/** ซูมภาพออก แว่นขยายลบ */
const IbZoomOut_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /><path d="M7.5 10.5h6" /></>);
/** ภาพไปเวลาเริ่มของบรรทัด วงเล็บเปิดกับลูกศรชี้เข้า */
const IbJumpStart_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M8 5H5v14h3" /><path d="M20 12H10" /><path d="m13 9-3 3 3 3" /></>);
/** ภาพไปเวลาจบของบรรทัด วงเล็บปิดกับลูกศรชี้เข้า */
const IbJumpEnd_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M16 5h3v14h-3" /><path d="M4 12h10" /><path d="m11 9 3 3-3 3" /></>);
/** เวลาเริ่มเป็นเฟรมที่เห็น วงเล็บเปิดคู่กรอบภาพ */
const IbSnapStart_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M7 5H4v14h3" /><rect x="10" y="7" width="10" height="10" rx="1.5" /></>);
/** เวลาจบเป็นเฟรมที่เห็น กรอบภาพคู่วงเล็บปิด */
const IbSnapEnd_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M17 5h3v14h-3" /><rect x="4" y="7" width="10" height="10" rx="1.5" /></>);
/** เลือกบรรทัดที่ขึ้นบนภาพ กรอบภาพมีแถวซับ */
const IbSelVisible_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 13h10M9 16.5h6" /></>);
/** สอดเวลาไปยังฉาก วงเล็บกับเพชร keyframe */
const IbSnapScene_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M7 5H4v14h3" /><path d="m15 6 5 6-5 6-5-6z" /></>);
/** เลื่อนบรรทัดไปเฟรมที่เห็น ก้อนบรรทัดกับลูกศรเข้าเส้นภาพ */
const IbToFrame_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M14 4v16" /><path d="M3 12h7" /><path d="m7 9 3 3-3 3" /><rect x="15.5" y="9" width="5" height="6" rx="1" /></>);
/** ตัวจัดการสไตล์ ตัว A กับวงสี */
const IbStyles_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="m3 19 5.5-14L14 19" /><path d="M5.2 14h6.6" /><circle cx="18.5" cy="15.5" r="3" /></>);
/** คุณสมบัติสคริปต์ เอกสารมีแถวข้อมูล */
const IbProps_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="M9 11h7M9 14.5h7M9 18h4" /></>);
/** ตัวช่วยแปล ตัวอักษรสองภาษา */
const IbTranslate_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M3 5h9M7.5 3v2" /><path d="M10 5c-1 4-3.5 7-7 8.5" /><path d="M5.5 8.5c1.5 2.5 3.5 4 6 5" /><path d="m13 21 4-10 4 10" /><path d="M14.5 17.5h5" /></>);
/** เปลี่ยนความละเอียด กรอบเล็กกับลูกศรขยาย */
const IbResample_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><rect x="3" y="12" width="9" height="9" rx="1.5" /><path d="M14 3h7v7" /><path d="m21 3-8 8" /></>);
/** สลับการแสดงแท็กในตาราง วงเล็บปีกกา */
const IbTagCycle_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M8 4c-2 0-3 1-3 3v2c0 1.5-1 3-2.5 3C4 12 5 13.5 5 15v2c0 2 1 3 3 3" /><path d="M16 4c2 0 3 1 3 3v2c0 1.5 1 3 2.5 3-1.5 0-2.5 1.5-2.5 3v2c0 2-1 3-3 3" /><path d="M10 12h4" /></>);
/** ปุ่มอื่นที่ไม่พอที่ในแถบ จุดสามจุด */
const IbMore_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><circle cx="5" cy="12" r="1.3" fill={stroke} /><circle cx="12" cy="12" r="1.3" fill={stroke} /><circle cx="19" cy="12" r="1.3" fill={stroke} /></>);
/** เล่นเฉพาะบรรทัด วงเล็บแดงคร่อมปุ่มเล่น (Aegisub button_playline) */
const IbPlayLine_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M6 4H3v16h3M18 4h3v16h-3" stroke="crimson" /><path d="M9 7.5v9l7.5-4.5z" /></>);
/** เมนูดูหนัง จอกับปุ่มเล่น (BUGS ข้อ 170) */
const IcWatch_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M10 8l5 2.5-5 2.5z" fill={stroke} /><path d="M8 21h8" /></>);
/** เมนูเฟรม ภาพสามช่องเรียงกันแบบแถบฟิล์ม (BUGS ข้อ 170) */
const IcFrames_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="2.5" y="6" width="5.5" height="12" rx="1" /><rect x="9.25" y="6" width="5.5" height="12" rx="1" /><rect x="16" y="6" width="5.5" height="12" rx="1" /><path d="M2.5 3.5h19M2.5 20.5h19" strokeWidth={1.4} /></>);
/** เมนูคลังภาพ ภาพซ้อนสองใบมีภูเขากับดวงอาทิตย์ (BUGS ข้อ 191 · มอคอัป docs/mockups/gallery-pick.html) */
const IcGallery_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><rect x="2.5" y="6.5" width="15" height="12" rx="1.5" /><path d="M6.5 3.5h13a2 2 0 0 1 2 2v10" /><path d="M5.5 16l3.5-3.5 2.5 2.5 2-2 2.5 2.5" /><circle cx="7.5" cy="10" r="1.2" /></>);
/** หัวใจของเฟรมที่ชอบ · fill เติมสีเมื่อกดแล้ว (BUGS ข้อ 170) */
/** สีหัวใจที่กดแล้ว สีเดียวกับป้ายหัวใจบนชั้นวาง (BUGS ข้อ 188.1 "กดแล้วหัวใจสีชมพู") */
export const LIKE_PINK = "#c2304f";
const IcLike_C = ({ size = 16, stroke = "currentColor", fill = false }: P & { fill?: boolean }) =>
  svg(size, 2, stroke, <path d="M12 20s-7.5-4.6-9.2-9.1C1.7 7.8 3.6 5 6.6 5c2.1 0 3.9 1.1 5.4 3 1.5-1.9 3.3-3 5.4-3 3 0 4.9 2.8 3.8 5.9C19.5 15.4 12 20 12 20z" fill={fill ? stroke : "none"} strokeLinejoin="round" />);
/** โหมดเลือกช่วงบนเส้นเวลา วงเล็บเหลี่ยมสองข้าง (BUGS ข้อ 170) */
const IbRange_C = ({ size = 15, stroke = "currentColor" }: P) =>
  svg(size, 2.2, stroke, <><path d="M8 5H5v14h3M16 5h3v14h-3" /><path d="M9 12h6" strokeWidth={1.6} /></>);

/** ตัวกรอง กรวย (BUGS ข้อ 208 ปุ่มเลือกส่วนที่นับ) */
const IcFilter_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M3 5h18l-7 8.5V19l-4 2v-7.5L3 5z" strokeLinejoin="round" />);
/** ชั้นซ้อน (BUGS ข้อ 208 กราฟซ้อนตามกลุ่ม) */
const IcLayers_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M12 3l9 5-9 5-9-5 9-5z" strokeLinejoin="round" /><path d="M3 13l9 5 9-5" strokeLinejoin="round" /></>);
/** บรรทัดข้อความ (BUGS ข้อ 208 กราฟซ้อนตามชนิดบรรทัด) */
const IcLines_C = ({ size = 14, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <path d="M4 6h16M4 12h11M4 18h14" strokeLinecap="round" />);

/* ไอคอนจาก Lucide (ISC สัญญาอยู่ public/licenses/lucide.txt) ตั้งต้นทั้งโปรแกรม · ชุดเดิมด้านบนเก็บไว้ครบ เลือกได้ในหน้าตั้งค่า หน้าตา (BUGS ข้อ 608)
   ขนาด สี ความหนาเส้น เอาจากไอคอนชุดเดิมตัวนั้น หน้าไหนสั่งขนาดหรือสีไว้ ได้เท่าเดิมทั้งสองชุด */
type Any = (p: P & { fill?: boolean }) => React.ReactElement;
function lu(classic: Any, L: LucideIcon): Any {
  return function Icon(p) {
    const set = useIconSet();
    const el = classic(p) as React.ReactElement<{ width?: number; stroke?: string; strokeWidth?: number }>;
    if (set !== "lucide") return el;
    const { width, stroke, strokeWidth } = el.props;
    return <L size={width} color={stroke} strokeWidth={strokeWidth} fill={p.fill ? stroke : "none"} aria-hidden="true" focusable="false" />;
  };
}
export const IcCopy = lu(IcCopy_C, Copy);
export const IcPaste = lu(IcPaste_C, ClipboardPaste);
export const IcPalette = lu(IcPalette_C, Palette);
export const IcCtxMenu = lu(IcCtxMenu_C, MousePointerClick);
export const IcExpand = lu(IcExpand_C, Maximize2);
export const IcShelf = lu(IcShelf_C, LibraryBig);
export const IcAdult = lu(IcAdult_C, Clapperboard);
export const IcPoster = lu(IcPoster_C, Image);
export const IcCheck = lu(IcCheck_C, ShieldCheck);
export const IcCompare = lu(IcCompare_C, GitCompare);
export const IcMix = lu(IcMix_C, Combine);
export const IcGraph = lu(IcGraph_C, AudioWaveform);
export const IcBitrate = lu(IcBitrate_C, ChartColumn);
export const IcSettings = lu(IcSettings_C, Settings);
export const IcCollapse = lu(IcCollapse_C, Minimize2);
export const IcSideHide = lu(IcSideHide_C, PanelLeftClose);
export const IcSideShow = lu(IcSideShow_C, PanelLeftOpen);
export const IcExternal = lu(IcExternal_C, ExternalLink);
export const IcLink = lu(IcLink_C, Link);
export const IcCoverS = lu(IcCoverS_C, Grid3x3);
export const IcCoverM = lu(IcCoverM_C, Grid2x2);
export const IcCoverL = lu(IcCoverL_C, Square);
export const IcTall = lu(IcTall_C, RectangleVertical);
export const IcWide = lu(IcWide_C, RectangleHorizontal);
export const IcInfo = lu(IcInfo_C, Info);
export const IcExtract = lu(IcExtract_C, PackageOpen);
export const IcDownload = lu(IcDownload_C, Download);
export const IcFile = lu(IcFile_C, File);
export const IcPlus = lu(IcPlus_C, Plus);
export const IcFolder = lu(IcFolder_C, Folder);
export const IcLogin = lu(IcLogin_C, LogIn);
export const IcCalendar = lu(IcCalendar_C, Calendar);
export const IcSubtitle = lu(IcSubtitle_C, Captions);
export const IcClock = lu(IcClock_C, Clock);
export const IcSearch = lu(IcSearch_C, Search);
export const IcChevronDown = lu(IcChevronDown_C, ChevronDown);
export const IcRefresh = lu(IcRefresh_C, RefreshCw);
export const IcKeyboard = lu(IcKeyboard_C, Keyboard);
export const IcClose = lu(IcClose_C, X);
export const IcStop = lu(IcStop_C, Square);
export const IcToTop = lu(IcToTop_C, ArrowUpToLine);
export const IcToBottom = lu(IcToBottom_C, ArrowDownToLine);
export const IcWatch = lu(IcWatch_C, Eye);
/** ตาเปิดกับตาปิด ปุ่มแสดงหรือซ่อน (BUGS ข้อ 719) */
const IcShow_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>);
const IcHide_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(size, 2, stroke, <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><path d="M4 20L20 4" /></>);
export const IcShow = lu(IcShow_C, Eye);
export const IcHide = lu(IcHide_C, EyeOff);
export const IcFrames = lu(IcFrames_C, Film);
export const IcGallery = lu(IcGallery_C, Images);
export const IcLike = lu(IcLike_C, Heart);
export const IcFilter = lu(IcFilter_C, Funnel);
export const IcLayers = lu(IcLayers_C, Layers);
export const IcLines = lu(IcLines_C, Code);
export const IbSwap = lu(IbSwap_C, ArrowLeftRight);
export const IbTrash = lu(IbTrash_C, Trash2);
export const IbBack = lu(IbBack_C, ChevronLeft);
export const IbNext = lu(IbNext_C, ChevronRight);
export const IbStop = lu(IbStop_C, Square);
export const IbTick = lu(IbTick_C, Check);
export const IbPencil = lu(IbPencil_C, Pencil);
export const IbSave = lu(IbSave_C, Download);
export const IbPlay = lu(IbPlay_C, Play);
export const IbPause = lu(IbPause_C, Pause);
export const IbToStart = lu(IbToStart_C, SkipBack);
export const IbToEnd = lu(IbToEnd_C, SkipForward);
export const IbLoop = lu(IbLoop_C, Repeat);
export const IbTable = lu(IbTable_C, Table);
export const IbEye = lu(IbEye_C, Eye);
export const IbCrop = lu(IbCrop_C, Crop);
export const IbRotL = lu(IbRotL_C, RotateCcw);
export const IbRotR = lu(IbRotR_C, RotateCw);
export const IbFlip = lu(IbFlip_C, FlipHorizontal2);
export const IbUndo = lu(IbUndo_C, Undo2);
export const IbUncheck = lu(IbUncheck_C, SquareMinus);
export const IbRedo = lu(IbRedo_C, Redo2);
export const IbBold = lu(IbBold_C, Bold);
export const IbItalic = lu(IbItalic_C, Italic);
export const IbUnderline = lu(IbUnderline_C, Underline);
export const IbStrike = lu(IbStrike_C, Strikethrough);
export const IbFont = lu(IbFont_C, Type);
export const IbDrop = lu(IbDrop_C, Pipette);
export const IbSplit = lu(IbSplit_C, Split);
export const IbMerge = lu(IbMerge_C, Merge);
export const IbRevert = lu(IbRevert_C, History);
export const IbEraser = lu(IbEraser_C, Eraser);
export const IbOriginal = lu(IbOriginal_C, FileImage);
export const IbFramePrev = lu(IbFramePrev_C, StepBack);
export const IbFrameNext = lu(IbFrameNext_C, StepForward);
export const IbFilm = lu(IbFilm_C, Film);
export const IbShiftTime = lu(IbShiftTime_C, Timer);
export const IbWand = lu(IbWand_C, WandSparkles);
export const IbTools = lu(IbTools_C, Wrench);
export const IbRows = lu(IbRows_C, Rows3);
export const IbSelect = lu(IbSelect_C, SquareDashedMousePointer);
export const IbJump = lu(IbJump_C, CornerDownRight);
export const IbCross = lu(IbCross_C, X);
export const IbDrag = lu(IbDrag_C, GripVertical);
export const IbMovePos = lu(IbMovePos_C, Move);
export const IbZoomIn = lu(IbZoomIn_C, ZoomIn);
export const IbZoomOut = lu(IbZoomOut_C, ZoomOut);
export const IbJumpStart = lu(IbJumpStart_C, ArrowLeftToLine);
export const IbJumpEnd = lu(IbJumpEnd_C, ArrowRightToLine);
export const IbSnapStart = lu(IbSnapStart_C, AlignStartVertical);
export const IbSnapEnd = lu(IbSnapEnd_C, AlignEndVertical);
export const IbSelVisible = lu(IbSelVisible_C, ScanEye);
export const IbSnapScene = lu(IbSnapScene_C, Scissors);
export const IbToFrame = lu(IbToFrame_C, Crosshair);
export const IbStyles = lu(IbStyles_C, Paintbrush);
export const IbProps = lu(IbProps_C, SlidersHorizontal);
export const IbTranslate = lu(IbTranslate_C, Languages);
export const IbResample = lu(IbResample_C, Scaling);
export const IbTagCycle = lu(IbTagCycle_C, Tags);
export const IbMore = lu(IbMore_C, Ellipsis);
export const IbPlayLine = lu(IbPlayLine_C, ListVideo);
export const IbRange = lu(IbRange_C, Brackets);

/** ชุดเดิมของห้าตัวสำหรับตัวอย่างในหน้าตั้งค่า ไม่ขึ้นกับชุดที่เลือกอยู่ */
export const IcFolderClassic = IcFolder_C, IcSearchClassic = IcSearch_C, IcSettingsClassic = IcSettings_C, IbPlayClassic = IbPlay_C, IbTrashClassic = IbTrash_C;

/** ไอคอนที่วาดไว้ในหน้าโดยตรง สลับชุดได้เหมือนไอคอนกลาง (BUGS ข้อ 608)
    c = ไอคอนชุดเดิมทั้งก้อน · L = ไอคอน Lucide ที่ความหมายเดียวกัน · ขนาด สี ความหนา คลาส สไตล์ ป้าย data-* เอาจากตัวเดิม */
export function Swap({ c, L }: { c: React.ReactElement; L: LucideIcon }) {
  const set = useIconSet();
  if (set !== "lucide") return c;
  const { children: _kids, viewBox: _vb, xmlns: _ns, width, height, stroke, strokeWidth, ...rest } = c.props as Record<string, unknown> & { width?: number | string; height?: number | string; stroke?: string; strokeWidth?: number | string };
  return <L {...rest} size={width ?? height} color={stroke} strokeWidth={strokeWidth} />;
}
