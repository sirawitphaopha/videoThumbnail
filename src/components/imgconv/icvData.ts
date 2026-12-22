/* ค่าตั้งต้นตาม BDSup2Sub++ รายการตัวเลือก ตัวช่วยเวลาและขนาดไฟล์ และคำอธิบาย ⓘ ทุกกล่องของหน้าต่างแปลงซับภาพ
   แยกจาก ImgConvDialog.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 9) เนื้อโค้ดยกมาทั้งก้อน */
import { type ImgReq } from "../../lib/api";
import { type Tip } from "../../lib/codecAdv";
import { tip } from "../../lib/tips";

export type Out = "sup" | "idx" | "xml";
export type Opts = Omit<ImgReq, "src" | "inMovie" | "tid" | "ff" | "kind" | "target" | "language"> & {
  out: Out;
  useRes: boolean;
  useScale: boolean;
  useFps: boolean;
  useMove: boolean;
};
/** ค่าตั้งต้นตาม BDSup2Sub++ (แคลร์ตั้งเฉพาะชนิดผล PGS) */
export const OPTS0: Opts = {
  engine: "bdsup",
  out: "sup",
  useRes: false,
  resolution: "1080",
  useScale: false,
  scaleX: 1,
  scaleY: 1,
  filter: "bilinear",
  useFps: false,
  fpsSource: "auto",
  fpsTarget: "keep",
  delay: 0,
  fixShort: false,
  minTime: 500,
  useMove: false,
  moveY: "none",
  ratio: 2.35,
  moveYOffset: 0,
  moveX: "none",
  moveXOffset: 0,
  cropY: 0,
  alignBase: false,
  palette: "create",
  fixInvisible: false,
  forced: "all",
  forceAll: "",
  alphaThr: 80,
  lumLow: 0,
  lumHi: 0,
};
export const FPS = ["23.975", "23.976", "24", "25", "29.97", "50", "59.94"];
export const RES: { v: ImgReq["resolution"]; label: string }[] = [
  { v: "1080", label: "1080p 1920 × 1080" },
  { v: "1440x1080", label: "1080p 1440 × 1080" },
  { v: "720", label: "720p 1280 × 720" },
  { v: "576", label: "PAL 720 × 576" },
  { v: "480", label: "NTSC 720 × 480" },
];
export const FILTERS: [value: string, label: string][] = [
  ["bilinear", "Bilinear"],
  ["triangle", "Triangle"],
  ["bicubic", "Bicubic"],
  ["bell", "Bell"],
  ["b-spline", "B-spline"],
  ["hermite", "Hermite"],
  ["lanczos3", "Lanczos3"],
  ["mitchell", "Mitchell"],
];
export const EXT: Record<Out, string> = { sup: "sup", idx: "idx", xml: "xml" };
export const OUT_NAME: Record<Out, string> = { sup: "PGS .sup", idx: "VobSub .idx", xml: "BDN XML" };
export const PER = 12;
export const load = <T>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? { ...d, ...JSON.parse(v) } : d;
  } catch {
    return d;
  }
};
export const keep = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ไม่มีที่เก็บ */
  }
};
export const nameOf = (p: string) => p.split(/[\\/]/).pop() ?? p;
/** เวลาแบบ 2:12.48 · เกินชั่วโมงเป็น 1:02:12.48 */
export const ts = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  const h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60;
  const sec = (s % 60).toFixed(2).padStart(5, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};
export const fsize = (b: number) =>
  b < 1048576
    ? `${Math.max(1, Math.round(b / 1024)).toLocaleString("en-US")} KB`
    : `${(b / 1048576).toLocaleString("en-US", { maximumFractionDigits: 1 })} MB`;
/** คำเตือนของ BDSup2Sub++ เป็นภาษาไทย · แบบที่ไม่รู้จักบอกคำเดิม */
export const warnTh = (w: string) => {
  const m = /end time of frame (\d+) <= start time/i.exec(w);
  return m ? `ภาพที่ ${m[1]} เวลาจบไม่เกินเวลาเริ่ม โปรแกรมแก้ให้แล้ว` : `คำเตือนจาก BDSup2Sub++ ว่า ${w}`;
};

export const INTRO_TIP: Tip = tip("icvData.INTRO_TIP");
export const ENGINE_TIP: Tip = tip("icvData.ENGINE_TIP");
export const OUT_TIP: Tip = tip("icvData.OUT_TIP");
export const RES_TIP: Tip = tip("icvData.RES_TIP");
export const SCALE_TIP: Tip = tip("icvData.SCALE_TIP");
export const FILTER_TIP: Tip = tip("icvData.FILTER_TIP");
export const FPS_TIP: Tip = tip("icvData.FPS_TIP");
export const DELAY_TIP: Tip = tip("icvData.DELAY_TIP");
export const SHORT_TIP: Tip = tip("icvData.SHORT_TIP");
export const MOVEY_TIP: Tip = tip("icvData.MOVEY_TIP");
export const RATIO_TIP: Tip = tip("icvData.RATIO_TIP");
export const BASE_TIP: Tip = tip("icvData.BASE_TIP");
export const MOVEX_TIP: Tip = tip("icvData.MOVEX_TIP");
export const PAL_TIP: Tip = tip("icvData.PAL_TIP");
export const INVIS_TIP: Tip = tip("icvData.INVIS_TIP");
export const FORCED_TIP: Tip = tip("icvData.FORCED_TIP");
export const FORCEALL_TIP: Tip = tip("icvData.FORCEALL_TIP");
export const VIEW_TIP: Tip = tip("icvData.VIEW_TIP");
export const LANG_TIP: Tip = tip("icvData.LANG_TIP");
export const ALPHA_TIP: Tip = tip("icvData.ALPHA_TIP");
export const LUM_TIP: Tip = tip("icvData.LUM_TIP");
/** Subtitle Edit เลื่อนเวลาให้เร็วขึ้นไม่ได้ (AUDIT-2026-12-12 ข้อ 23) */
export const DELAY_SE = "Subtitle Edit เลื่อนเวลาให้เร็วขึ้นไม่ได้ ตั้งเลื่อนเวลาเป็น 0 ขึ้นไปก่อนแปลง";
