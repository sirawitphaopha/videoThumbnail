/* ไอคอนทุกตัวของโปรแกรม วาดเป็น SVG ในไฟล์ ไม่ใช้ตัวอักษรพิเศษ (web-craft 6 · form-input ⑤)
   เส้นทั้งหมดยกจากหน้าตาต้นแบบ docs/mockups/poster-shelf.html
   ไอคอนเป็นของประดับ ใส่ aria-hidden เสมอ ชื่อปุ่มอยู่ที่ตัวปุ่ม */
import { useIconSet } from "../lib/iconSet";
import {
  type LucideIcon,
  AlignEndVertical,
  AlignStartVertical,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  AudioWaveform,
  Bold,
  Brackets,
  Calendar,
  Captions,
  ChartColumn,
  ChartPie,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleQuestionMark,
  Clapperboard,
  ClipboardPaste,
  Clock,
  Code,
  Combine,
  Copy,
  CornerDownRight,
  Crop,
  Crosshair,
  Download,
  Ellipsis,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileImage,
  Film,
  FlipHorizontal2,
  Folder,
  Funnel,
  GitCompare,
  Grid2x2,
  Grid3x3,
  GripVertical,
  Heart,
  History,
  Image,
  Images,
  Info,
  Italic,
  Keyboard,
  Languages,
  Layers,
  LibraryBig,
  Link,
  ListVideo,
  LogIn,
  Maximize2,
  Merge,
  Minimize2,
  MousePointerClick,
  Move,
  PackageOpen,
  Paintbrush,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  Redo2,
  RefreshCw,
  Repeat,
  RotateCcw,
  RotateCw,
  Rows3,
  Scaling,
  ScanEye,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Split,
  Square,
  SquareDashedMousePointer,
  SquareMinus,
  StepBack,
  StepForward,
  Strikethrough,
  Table,
  Tags,
  Timer,
  Trash2,
  Type,
  Underline,
  Undo2,
  WandSparkles,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { type P, svg } from "./icons/svg";
import {
  IcCopy_C,
  IcPaste_C,
  IcPalette_C,
  IbSwap_C,
  IbTrash_C,
  IbBack_C,
  IbNext_C,
  IbYearBack_C,
  IbYearNext_C,
  IbStop_C,
  IbTick_C,
  IbPencil_C,
  IbSave_C,
  IbPlay_C,
  IcCtxMenu_C,
  IbPause_C,
  IbToStart_C,
  IbToEnd_C,
  IbLoop_C,
  IbTable_C,
  IbEye_C,
  IbCrop_C,
  IbRotL_C,
  IbRotR_C,
  IbFlip_C,
  IcExpand_C,
  IcShelf_C,
  IcAdult_C,
  IcPoster_C,
  IcCheck_C,
  IcCompare_C,
  IcMix_C,
  IcGraph_C,
  IcBitrate_C,
  IcDash_C,
  IcSettings_C,
  IcCollapse_C,
  IcSideHide_C,
  IcSideShow_C,
  IcExternal_C,
  IcLink_C,
  IcCoverS_C,
  IcCoverM_C,
  IcCoverL_C,
  IcTall_C,
  IcWide_C,
} from "./icons/basic";
import {
  IcInfo_C,
  IcExtract_C,
  IcDownload_C,
  IcFile_C,
  IcUnknown_C,
  IcPlus_C,
  IcFolder_C,
  IcLogin_C,
  IcCalendar_C,
  IcSubtitle_C,
  IcClock_C,
  IcSearch_C,
  IcChevronDown_C,
  IcRefresh_C,
  IcKeyboard_C,
  IcClose_C,
  IcStop_C,
  IcToTop_C,
  IcToBottom_C,
  IcWatch_C,
  IcFrames_C,
  IcGallery_C,
  IcLike_C,
  IbRange_C,
  IcFilter_C,
  IcLayers_C,
  IcLines_C,
} from "./icons/files";
import {
  IbUndo_C,
  IbUncheck_C,
  IbRedo_C,
  IbBold_C,
  IbItalic_C,
  IbUnderline_C,
  IbStrike_C,
  IbFont_C,
  IbDrop_C,
  IbSplit_C,
  IbMerge_C,
  IbRevert_C,
  IbEraser_C,
  IbOriginal_C,
  IbFramePrev_C,
  IbFrameNext_C,
  IbFilm_C,
  IbShiftTime_C,
  IbWand_C,
  IbTools_C,
  IbRows_C,
  IbSelect_C,
  IbJump_C,
  IbCross_C,
  IbDrag_C,
  IbMovePos_C,
} from "./icons/subtitle";
import {
  IbZoomIn_C,
  IbZoomOut_C,
  IbJumpStart_C,
  IbJumpEnd_C,
  IbSnapStart_C,
  IbSnapEnd_C,
  IbSelVisible_C,
  IbSnapScene_C,
  IbToFrame_C,
  IbStyles_C,
  IbProps_C,
  IbTranslate_C,
  IbResample_C,
  IbTagCycle_C,
  IbMore_C,
  IbPlayLine_C,
} from "./icons/subtitleTools";

export { IcBrand, IcFont, IcKanji } from "./icons/basic";
export { TbMin, TbMax, TbRestore, TbClose, LIKE_PINK } from "./icons/files";

/* ไอคอนจาก Lucide (ISC สัญญาอยู่ public/licenses/lucide.txt) ตั้งต้นทั้งโปรแกรม · ชุดเดิมด้านบนเก็บไว้ครบ เลือกได้ในหน้าตั้งค่า หน้าตา (BUGS ข้อ 608)
   ขนาด สี ความหนาเส้น เอาจากไอคอนชุดเดิมตัวนั้น หน้าไหนสั่งขนาดหรือสีไว้ ได้เท่าเดิมทั้งสองชุด */
type Any = (p: P & { fill?: boolean }) => React.ReactElement;
function lu(classic: Any, L: LucideIcon): Any {
  return function Icon(p) {
    const set = useIconSet();
    const el = classic(p) as React.ReactElement<{ width?: number; stroke?: string; strokeWidth?: number }>;
    if (set !== "lucide") return el;
    const { width, stroke, strokeWidth } = el.props;
    return (
      <L
        size={width}
        color={stroke}
        strokeWidth={strokeWidth}
        fill={p.fill ? stroke : "none"}
        aria-hidden="true"
        focusable="false"
      />
    );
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
export const IcDash = lu(IcDash_C, ChartPie);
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
/** ยังไม่รู้คำตอบ · คนละรูปกับปุ่มหมายเหตุ ไม่ดูเหมือนปุ่มกดได้ (BUGS ข้อ 780) */
export const IcUnknown = lu(IcUnknown_C, CircleQuestionMark);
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
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  );
const IcHide_C = ({ size = 18, stroke = "currentColor" }: P) =>
  svg(
    size,
    2,
    stroke,
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <path d="M4 20L20 4" />
    </>,
  );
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
export const IbYearBack = lu(IbYearBack_C, ChevronsLeft);
export const IbYearNext = lu(IbYearNext_C, ChevronsRight);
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
export const IcFolderClassic = IcFolder_C,
  IcSearchClassic = IcSearch_C,
  IcSettingsClassic = IcSettings_C,
  IbPlayClassic = IbPlay_C,
  IbTrashClassic = IbTrash_C;

/** ไอคอนที่วาดไว้ในหน้าโดยตรง สลับชุดได้เหมือนไอคอนกลาง (BUGS ข้อ 608)
    c = ไอคอนชุดเดิมทั้งก้อน · L = ไอคอน Lucide ที่ความหมายเดียวกัน · ขนาด สี ความหนา คลาส สไตล์ ป้าย data-* เอาจากตัวเดิม */
export function Swap({ c, L }: { c: React.ReactElement; L: LucideIcon }) {
  const set = useIconSet();
  if (set !== "lucide") return c;
  const {
    children: _kids,
    viewBox: _vb,
    xmlns: _ns,
    width,
    height,
    stroke,
    strokeWidth,
    ...rest
  } = c.props as Record<string, unknown> & {
    width?: number | string;
    height?: number | string;
    stroke?: string;
    strokeWidth?: number | string;
  };
  return <L {...rest} size={width ?? height} color={stroke} strokeWidth={strokeWidth} />;
}
