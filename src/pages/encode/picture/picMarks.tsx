/* ไอคอนกับชื่อของทุกหมวดและทุกตัวเลือกในหน้าต่างปรับภาพ ที่เดียว (BUGS ข้อ 1074 1073)
   เรื่องที่หน้า encode มีไอคอนอยู่แล้วใช้ตัวเดียวกัน เช่น ขนาดภาพ สี ซับ อนิเมะ */
import {
  IbCrop,
  IbEraser,
  IbFlip,
  IbJumpEnd,
  IbJumpStart,
  IbResample,
  IbRotL,
  IbRotR,
  IbShiftTime,
  IbTools,
  IcCoverL,
  IcFile,
  IcPalette,
  IcRefresh,
  IcSubtitle,
  IcTall,
  IcToBottom,
  IcToTop,
  IcWide,
} from "../../../components/icons";
import {
  IcCap,
  IcCornerBl,
  IcCornerBr,
  IcCornerMid,
  IcCornerTl,
  IcCornerTr,
  IcFilmRoll,
  IcFit,
  IcFlipV,
  IcGrain,
  IcInterlace,
  IcNothing,
  IcPadBottom,
  IcPadLeft,
  IcPadRight,
  IcPadTop,
  IcSharp,
  IcSmooth,
  IcSparkle,
  IcSteady,
} from "../../../components/icons/encode";
import type { DdOption } from "../../../components/dropdown/types";
import type { Corner, PictureFilters } from "../../../lib/api";
import type { PicTab, Side } from "../../../lib/encode/filters";
import { RATES, rateText } from "../../../lib/encode/fps";

type Mark = (p: { size?: number }) => React.ReactElement;
const S = 14;

export const TAB: Record<PicTab, { name: string; Mark: Mark }> = {
  crop: { name: "ตัดขอบ", Mark: IbCrop },
  size: { name: "ขนาดและสัดส่วน", Mark: IbResample },
  scan: { name: "ภาพสลับเส้น", Mark: IcInterlace },
  fps: { name: "เฟรมเรต", Mark: IbShiftTime },
  clean: { name: "ทำความสะอาด", Mark: IbEraser },
  sharp: { name: "คม", Mark: IcSharp },
  color: { name: "สี", Mark: IcPalette },
  text: { name: "ซับและข้อความ", Mark: IcSubtitle },
};
export const CROP_MARK: Record<Side, Mark> = {
  top: IcToTop,
  bottom: IcToBottom,
  left: IbJumpStart,
  right: IbJumpEnd,
};
export const PAD_MARK: Record<Side, Mark> = {
  top: IcPadTop,
  bottom: IcPadBottom,
  left: IcPadLeft,
  right: IcPadRight,
};

type Options<T extends string> = DdOption<T>[];
const off = <T extends string>(label: string) => ({ value: "" as T, label, icon: <IcNothing size={S} /> });

export const SHORTS: Options<string> = [
  { value: "0", label: "เท่าต้นฉบับ", icon: <IcNothing size={S} /> },
  ...[2160, 1440, 1080, 720, 576, 480, 360].map((n) => ({
    value: String(n),
    label: String(n),
    note: { 2160: "4K", 1440: "2K", 576: "DVD PAL", 480: "DVD NTSC" }[n],
    icon: <IbResample size={S} />,
  })),
];
export const ASPECTS: Options<string> = [
  off("ตามต้นฉบับ"),
  { value: "9:16", label: "9:16", note: "TikTok Reels Shorts", icon: <IcTall size={S} /> },
  { value: "4:5", label: "4:5", note: "Instagram", icon: <IcTall size={S} /> },
  { value: "1:1", label: "1:1", icon: <IcCoverL size={S} /> },
  { value: "4:3", label: "4:3", icon: <IcWide size={S} /> },
  { value: "16:9", label: "16:9", icon: <IcWide size={S} /> },
  { value: "1.85:1", label: "1.85:1", icon: <IcWide size={S} /> },
  { value: "2.39:1", label: "2.39:1", icon: <IcWide size={S} /> },
];
export const FITS: Options<string> = [
  { value: "crop", label: "ตัดส่วนเกิน", icon: <IbCrop size={S} /> },
  { value: "blur", label: "เห็นครบ พื้นหลังเบลอ", icon: <IcFit size={S} /> },
  { value: "pad", label: "เห็นครบ เติมขอบดำ", icon: <IcPadTop size={S} /> },
];
export const SCALERS: Options<PictureFilters["scaler"]> = (
  [
    ["lanczos", "คมที่สุด"],
    ["spline", "คมและนุ่มกว่า"],
    ["bicubic", "กลาง"],
    ["bilinear", "นุ่ม"],
    ["area", "ย่อมาก ๆ"],
  ] as const
).map(([value, note]) => ({ value, label: value, note, icon: <IbTools size={S} /> }));
export const TURNS: Options<string> = [
  { value: "0", label: "ไม่หมุน", icon: <IcNothing size={S} /> },
  { value: "90", label: "ตามเข็ม 90°", icon: <IbRotR size={S} /> },
  { value: "180", label: "กลับหัว 180°", icon: <IcRefresh size={S} /> },
  { value: "270", label: "ทวนเข็ม 90°", icon: <IbRotL size={S} /> },
];
export const FLIPS: Options<PictureFilters["flip"]> = [
  off("ไม่กลับ"),
  { value: "h", label: "ซ้ายเป็นขวา", icon: <IbFlip size={S} /> },
  { value: "v", label: "บนเป็นล่าง", icon: <IcFlipV size={S} /> },
];
export const SCANS: Options<PictureFilters["scan"]> = [
  off("ปิด"),
  { value: "deint", label: "แก้สลับเส้น", icon: <IcInterlace size={S} /> },
  { value: "ivtc", label: "คืนฟิล์ม IVTC", icon: <IcFilmRoll size={S} /> },
  { value: "ivtcAnime", label: "คืนฟิล์ม อนิเมะ", icon: <IcSparkle size={S} /> },
];
export const DEINTS: Options<PictureFilters["deint"]> = (
  [
    ["bwdif", "แนะนำ"],
    ["yadif", "เร็วกว่า"],
    ["nnedi", "คมสุด ช้ามาก"],
  ] as const
).map(([value, note]) => ({ value, label: value, note, icon: <IbTools size={S} /> }));
export const FPS_MODES: Options<PictureFilters["fps"]["mode"]> = [
  off("ตามต้นฉบับ"),
  { value: "cfr", label: "คงที่", icon: <IcSteady size={S} /> },
  { value: "cap", label: "ไม่เกิน", icon: <IcCap size={S} /> },
  { value: "smooth", label: "แทรกเฟรมให้ลื่น", icon: <IcSmooth size={S} /> },
];
export const RATE_LIST: Options<string> = RATES.map((value) => ({
  value,
  label: rateText(value),
  icon: <IbShiftTime size={S} />,
}));
export const NOISES: Options<PictureFilters["noise"]["kind"]> = [
  off("ปิด"),
  { value: "hqdn3d", label: "hqdn3d", note: "เร็ว", icon: <IcGrain size={S} /> },
  { value: "nlmeans", label: "NLMeans", note: "เก็บลายดี ช้า", icon: <IcGrain size={S} /> },
  { value: "bm3d", label: "BM3D", note: "ดีสุด ช้ามาก", icon: <IcGrain size={S} /> },
];
export const SHARPENS: Options<PictureFilters["sharpen"]["kind"]> = [
  off("ปิด"),
  { value: "unsharp", label: "Unsharp", icon: <IcSharp size={S} /> },
  { value: "cas", label: "CAS", note: "ขอบไม่เป็นเงา", icon: <IcSharp size={S} /> },
];
export const CORNERS: Options<Corner> = [
  { value: "tl", label: "ซ้ายบน", icon: <IcCornerTl size={S} /> },
  { value: "tr", label: "ขวาบน", icon: <IcCornerTr size={S} /> },
  { value: "bl", label: "ซ้ายล่าง", icon: <IcCornerBl size={S} /> },
  { value: "br", label: "ขวาล่าง", icon: <IcCornerBr size={S} /> },
  { value: "center", label: "กลางภาพ", icon: <IcCornerMid size={S} /> },
];
/** ไอคอนบนปุ่มดรอปดาวน์ คือไอคอนของตัวเลือกที่เลือกอยู่ */
export const markOf = <T extends string>(list: Options<T>, value: T) => list.find((o) => o.value === value)?.icon;
export const FILE_MARK = <IcFile size={S} />;
