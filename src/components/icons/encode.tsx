/* ไอคอนของระบบ encode กับฉาก (BUGS ข้อ 1065 1073) สลับตามชุดไอคอนที่เลือกแบบเดียวกับไอคอนกลางใน icons.tsx
   ไอคอนหนึ่งตัวแปลว่าอย่างเดียวทั้งระบบ ตัวที่ชุดกลางมีอยู่แล้วใช้จากที่นั่น ไม่เพิ่มซ้ำที่นี่ */
import {
  Aperture,
  Archive,
  Blend,
  Bookmark,
  Bot,
  ChartArea,
  ChartSpline,
  CircleDot,
  CircleMinus,
  CloudSun,
  Columns4,
  Contrast,
  CopyMinus,
  Disc,
  Droplets,
  Eclipse,
  Equal,
  FastForward,
  Feather,
  FileCheck,
  FileVideoCamera,
  Film,
  Flag,
  FlagTriangleRight,
  FlaskConical,
  FlipVertical2,
  Focus,
  FolderTree,
  Frame,
  Gauge,
  Globe,
  Grip,
  HardDrive,
  ImageUpscale,
  Lightbulb,
  MemoryStick,
  MessageSquareText,
  Minus,
  MonitorSmartphone,
  Moon,
  MoonStar,
  Package,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Power,
  Proportions,
  Rainbow,
  Rows4,
  Ruler,
  ScanSearch,
  Scissors,
  Sparkles,
  Spline,
  SquareArrowDownLeft,
  SquareArrowDownRight,
  SquareArrowUpLeft,
  SquareArrowUpRight,
  SquareDot,
  SquareStack,
  Stamp,
  Star,
  StretchHorizontal,
  Sun,
  SunDim,
  Sunrise,
  Sunset,
  SwatchBook,
  Terminal,
  Thermometer,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Upload,
  User,
  Vibrate,
  Video,
  Watch,
  Zap,
} from "lucide-react";
import { make } from "./text";

export const IcEncode = make("M14 2H6v20h12V6zM14 2v4h4M10 12v5l4-2.5z", FileVideoCamera);
export const IcScene = make(
  "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.2 8.2L20 20M8.2 15.8L20 4M13 13l-1-1",
  Scissors,
);
export const IcFilmRoll = make("M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M7 12h10", Film);

/* ---------- ไฟล์ที่ได้ ---------- */
/** กล่องไฟล์ MKV MP4 */
export const IcBox = make("M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9", Package);
/** กล่องของแผ่นและทีวี TS M2TS MXF */
export const IcDisc = make("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z", Disc);
/** ไฟล์ใหม่ที่จะได้ */
export const IcOut = make("M14 3H6v18h12V7zM14 3v4h4M9 14.5l2 2 4-4", FileCheck);
export const IcSun = make(
  "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  Sun,
);
/** ข้อมูลความสว่างที่จดไว้ทีละฉาก Dolby Vision กับ HDR10+ */
export const IcSceneLight = make("M3 3v18h18M7 17v-4l3.5-5 4 3.5L20 6v11z", ChartArea);
/** ความสว่างเฉลี่ย คู่กับดวงอาทิตย์เต็มที่แปลว่าสูงสุด */
export const IcAverage = make("M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 4h.01M12 20h.01M20 12h.01M4 12h.01", SunDim);
/** บทของหนัง */
export const IcChapter = make("M6 3h12v18l-6-4.5L6 21z", Bookmark);
export const IcGauge = make("M4.5 17.5a9 9 0 1 1 15 0M12 14l4-5", Gauge);

/* ---------- หมวดของชุดตั้งต้น ---------- */
export const IcSparkle = make("M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4M17 5h4", Sparkles);
export const IcDevice = make("M3 5h13v9H3zM7 18h5M9.5 14v4M17 10h4v10h-4z", MonitorSmartphone);
export const IcGlobe = make(
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  Globe,
);
export const IcCamera = make("M3 7h12v10H3zM15 11l6-3v8l-6-3z", Video);
export const IcArchive = make("M3 5h18v4H3zM5 9v11h14V9M10 13h4", Archive);
export const IcMine = make("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.5 3.5-7 8-7s8 2.5 8 7", User);

/* ---------- เดินคิว ---------- */
export const IcWarn = make("M12 3.5L2.5 20h19zM12 10v4.5M12 17.3h.01", TriangleAlert);
export const IcDrive = make("M4 13h16v6H4zM4 13l3-8h10l3 8M7.5 16h.01M11 16h.01", HardDrive);
/** แรมของเครื่อง */
export const IcRam = make("M4 7h16v9H4zM8 10v3M12 10v3M16 10v3M7 16v3M12 16v3M17 16v3", MemoryStick);
export const IcUpload = make("M12 16V4M7 9l5-5 5 5M4 17v3h16v-3", Upload);
export const IcMinus = make("M5 12h14", Minus);
/** ซ้อมช่วงสั้นก่อนแปลงทั้งเรื่อง */
export const IcRehearse = make(
  "M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9",
  FlaskConical,
);
/** ทำพร้อมกันหลายเรื่อง */
export const IcParallel = make("M9 9h11v11H9zM5 15H4V4h11v1", SquareStack);
/** แบ่งเรื่องเป็นท่อน */
export const IcSegments = make("M3 5h18v14H3zM7.5 5v14M12 5v14M16.5 5v14", Columns4);
/** ให้โปรแกรมอื่นใช้เครื่องก่อน */
export const IcCalm = make("M20 4C12 4 7 9 7 15v2h2c6 0 11-5 11-13zM4 20L15 9", Feather);
/** ถึงปลายทางแล้วทำอะไร */
export const IcFlag = make("M5 21V4h13l-3 4 3 4H5", Flag);
export const IcNothing = make("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12h8", CircleMinus);
export const IcMoon = make("M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z", Moon);
export const IcPower = make("M12 3v9M6.5 7a8 8 0 1 0 11 0", Power);

/* ---------- หน้าต่างปรับภาพ (BUGS ข้อ 1074) ช่องไหนใช้ตัวไหนอยู่ pages/encode/picture/picMarks.tsx ---------- */
/** หน้าต่างปรับภาพ */
export const IcAdjust = make(
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3l4 7M20 9h-8M19 17l-5-7M9 20l3-8M4 15h8M6 6l5 8",
  Aperture,
);
/** สิ่งที่โปรแกรมหาเจอในไฟล์ */
export const IcFound = make(
  "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M11 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM13.2 13.2L16 16",
  ScanSearch,
);

/* ---------- ปรับภาพ ขนาดและสัดส่วน ---------- */
export const IcUpscale = make("M4 12v8h8M4 20l7-7M14 4h6v6M20 4l-7 7", ImageUpscale);
export const IcRatio = make("M3 6h18v12H3zM9 6v12M3 12h6", Proportions);
/** วิธีทำให้ได้สัดส่วน */
export const IcFit = make("M7 3v18M17 3v18M3 7h18M3 17h18", Frame);
export const IcFlipV = make("M3 12h18M6 9V4h12zM6 15v5h12z", FlipVertical2);
export const IcPadTop = make("M4 4h16v16H4zM4 9h16", PanelTop);
export const IcPadBottom = make("M4 4h16v16H4zM4 15h16", PanelBottom);
export const IcPadLeft = make("M4 4h16v16H4zM9 4v16", PanelLeft);
export const IcPadRight = make("M4 4h16v16H4zM15 4v16", PanelRight);
/** ขนาดจริงหนึ่งจุดต่อหนึ่งจุด */
export const IcReal = make("M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2", Ruler);

/* ---------- ปรับภาพ ภาพสลับเส้นกับเฟรมเรต ---------- */
export const IcInterlace = make("M4 5h16M4 10h16M4 15h16M4 20h16", Rows4);
export const IcDouble = make("M4 6l8 6-8 6zM12 6l8 6-8 6z", FastForward);
export const IcSteady = make("M5 9h14M5 15h14", Equal);
export const IcCap = make("M3 7l6 6 4-4 8 8M21 12v5h-5", TrendingDown);
export const IcGrew = make("M3 17l6-6 4 4 8-8M21 12V7h-5", TrendingUp);
/** แทรกเฟรมให้ภาพลื่น */
export const IcSmooth = make("M4 19C4 10 20 14 20 5M4 21v-4M20 3v4", Spline);
export const IcDedup = make("M9 9h12v12H9zM5 15H3V3h12v2M12 15h6", CopyMinus);
export const IcFadeIn = make("M4 18h16M7 14a5 5 0 0 1 10 0M12 3v4M9.5 5L12 2.5 14.5 5", Sunrise);
export const IcFadeOut = make("M4 18h16M7 14a5 5 0 0 1 10 0M12 2.5v4M9.5 4.5L12 7l2.5-2.5", Sunset);

/* ---------- ปรับภาพ ทำความสะอาดกับความคม ---------- */
export const IcGrain = make(
  "M6 6h.01M12 6h.01M18 6h.01M6 12h.01M12 12h.01M18 12h.01M6 18h.01M12 18h.01M18 18h.01",
  Grip,
);
export const IcBands = make("M4 5h16v5H4zM4 14h16v5H4z", StretchHorizontal);
export const IcFlicker = make("M13 3L5 14h6l-1 7 8-11h-6z", Zap);
export const IcShake = make("M8 5h8v14H8zM4 9l2 2-2 2 2 2M20 9l-2 2 2 2-2 2", Vibrate);
export const IcSharp = make("M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", Focus);
/** เกลี่ยเฉพาะสี */
export const IcChroma = make("M8 4c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8zM16 10c2 3 4 5 4 7a4 4 0 0 1-7 2", Droplets);

/* ---------- ปรับภาพ สี ---------- */
export const IcBright = make("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z", Lightbulb);
export const IcContrast = make("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 8h7M12 12h9M12 16h7", Contrast);
export const IcVivid = make("M3 18a9 9 0 0 1 18 0M7 18a5 5 0 0 1 10 0M11 18a1 1 0 0 1 2 0", Rainbow);
export const IcGamma = make("M4 4v16h16M7 16c1-6 4-9 12-9", ChartSpline);
export const IcWarmth = make("M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v8", Thermometer);
/** ส่วนมืดของภาพ และฉากมืด */
export const IcDark = make("M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5zM18 3v4M16 5h4", MoonStar);
export const IcMid = make(
  "M8 19h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1A3 3 0 0 0 8 19zM12 3v2M5 6l1.4 1.4M19 6l-1.4 1.4",
  CloudSun,
);
/** ส่วนสว่างของภาพ และฉากสว่าง */
export const IcLight = make("M12 3.5l2.6 5.6 6 .7-4.4 4.2 1.1 6L12 17l-5.3 3 1.1-6L3.4 9.8l6-.7z", Star);
/** สีของช่องแดง เขียว น้ำเงิน ระบายด้วยคลาส */
export const IcChannel = make("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11.5h.01", CircleDot);
export const IcGray = make("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3a7 7 0 0 0 0 18", Eclipse);
export const IcLut = make("M4 4h6v16H4zM10 9l5-5 4 4-9 9M10 20h10v-6h-4", SwatchBook);

/* ---------- ปรับภาพ ซับและข้อความ ---------- */
export const IcLogo = make("M5 21h14M6 17h12v-3l-4-2c-1-3 1-4 1-6a3 3 0 0 0-6 0c0 2 2 3 1 6l-4 2z", Stamp);
export const IcAlpha = make(
  "M9 4a5.5 5.5 0 1 0 0 11A5.5 5.5 0 0 0 9 4zM15 9a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z",
  Blend,
);
/* ---------- คิวอัตโนมัติ (แผน encode ชั้น 5.4) ---------- */
export const IcRobot = make("M12 8V4H8M4 8h16v12H4zM2 14h2M20 14h2M15 13v2M9 13v2", Bot);
export const IcTerminal = make("M4 17l6-5-6-5M12 19h8", Terminal);
export const IcBranch = make("M4 4v14h6M4 8h6M10 5h10v6H10zM10 15h10v6H10z", FolderTree);
export const IcHalt = make("M5 21V4M5 4h13l-3 4.5 3 4.5H5", FlagTriangleRight);
export const IcWords = make("M4 4h16v12H9l-5 4zM8 8h8M8 12h5", MessageSquareText);
export const IcTimecode = make(
  "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 9.5V12l1.5 1M9 7l1-4h4l1 4M9 17l1 4h4l1-4",
  Watch,
);
export const IcCornerTl = make("M4 4h16v16H4zM8 13V8h5M8 8l8 8", SquareArrowUpLeft);
export const IcCornerTr = make("M4 4h16v16H4zM11 8h5v5M16 8l-8 8", SquareArrowUpRight);
export const IcCornerBl = make("M4 4h16v16H4zM8 11v5h5M8 16l8-8", SquareArrowDownLeft);
export const IcCornerBr = make("M4 4h16v16H4zM16 11v5h-5M16 16L8 8", SquareArrowDownRight);
export const IcCornerMid = make("M4 4h16v16H4zM12 11.5h.01", SquareDot);
