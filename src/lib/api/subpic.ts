/* คำสั่งส่งออกซับเป็น PGS และแปลงซับภาพ (pgsApi imgApi) กับชนิดข้อมูล (แยกจาก subs.ts BUGS ข้อ 729.2) */
import { call } from "./core";
import type { SubDoc } from "./subdoc";

/** ส่งออกซับเป็น PGS ไฟล์ .sup (pgs.rs · BUGS ข้อ 118) · ระหว่างทำส่ง pgs-progress { done total } · ไฟล์มีอยู่แล้วตอบ exists · หยุดตอบ stopped */
export type PgsOut = {
  path: string;
  images: number;
  reduced: number;
  merged: number;
  maxColors: number;
  bytes: number;
  palUpdates: number;
  reused: number;
  late: number;
  dropped: number;
};
/** ส่วนปรับแต่ง PGS (pgs.rs PgsOpts) · ตัวในโปรแกรมใช้ colors ถึง windows · SUPer ใช้ compression ถึง ahead */
export type PgsOpts = {
  colors: number;
  matrix: "auto" | "709" | "601";
  vsfilter: boolean;
  vivid: number;
  dither: boolean;
  windows: number;
  compression: number;
  quantizer: number;
  layout: number;
  redraw: number;
  maxKbps: number;
  allowNormal: boolean;
  ahead: boolean;
};
/** หน้าตาซับ SRT ตอนทำเป็นภาพ (pgs.rs SrtStyle) · ขนาด ขอบ เงา ระยะ คิดที่ภาพสูง 1080 · สี #RRGGBB
    align แป้นตัวเลข 1 ถึง 9 · lineSpacing contentAlign box* มีเฉพาะ Subtitle Edit (SeConv) */
export type SrtStyle = {
  font: string;
  size: number;
  bold: boolean;
  italic: boolean;
  color: string;
  outlineColor: string;
  outline: number;
  shadow: number;
  shadowColor: string;
  shadowOpacity: number;
  marginV: number;
  align: number;
  marginH: number;
  lineSpacing: number;
  contentAlign: "left" | "center" | "right" | "from-alignment";
  boxType: "none" | "one-box" | "box-per-line";
  boxColor: string;
  boxOpacity: number;
  boxPadding: number;
  boxRadius: number;
};
/** shelf ตัวในโปรแกรม · super SUPer · seconv Subtitle Edit */
export type PgsEngine = "shelf" | "super" | "seconv";
export type PgsReq = {
  target: string;
  w: number;
  h: number;
  fpsNum: number;
  fpsDen: number;
  movie: string | null;
  engine?: PgsEngine;
  opts?: PgsOpts;
  style?: SrtStyle | null;
};
/** ขนาดไฟล์ที่คาด (pgs.rs estimate) */
export type PgsEstimate = { images: number; bytes: number; sampled: number };
/** สีหลักสีหนึ่งของ ASS กับสีเดียวกันใน PGS · de ความต่างแบบ ΔE · share สัดส่วนของจุดทึบในซับ % */
export type PgsColorPair = { ass: string; pgs: string; de: number; share: number };
export type PgsPreview = {
  ass: string | null;
  pgs: string;
  pgsAlpha: string;
  w: number;
  h: number;
  colors: PgsColorPair[];
  mean: number;
  max: number;
  before: number;
  after: number;
  bg: "movie" | "plain";
  empty: boolean;
  mangled: boolean;
};
export const pgsApi = {
  /** ฟอนต์ที่ซับเรียกแต่ไม่มีทั้งในเครื่อง ในหนัง และข้างไฟล์ */
  fontsLost: (doc: SubDoc, movie: string | null) => call<string[]>("pgs_fonts_lost", { doc, movie }),
  export: (doc: SubDoc, req: PgsReq) => call<PgsOut>("pgs_export", { doc, req }),
  cancel: () => call<void>("pgs_cancel"),
  /** ภาพตัวอย่างที่เวลา at ms · sample ประโยคตัวอย่างของ SRT */
  preview: (doc: SubDoc, req: PgsReq, at: number, sample: string | null) =>
    call<PgsPreview>("pgs_preview", { doc, req, at, sample }),
  engines: () => call<{ superOk: boolean; seconvOk: boolean }>("pgs_engines"),
  estimate: (doc: SubDoc, req: PgsReq) => call<PgsEstimate>("pgs_estimate", { doc, req }),
};

/* ---------- แปลงซับภาพเป็นซับภาพ (imgconv.rs · BUGS ข้อ 125) ---------- */
/** ตัวเลือกตรงกับ ImgReq ใน imgconv.rs · ชื่อตัวเลือกของ BDSup2Sub++ อยู่ในคอมเมนต์ฝั่ง Rust */
export type ImgReq = {
  src: string;
  inMovie: boolean;
  tid: number;
  ff: number;
  kind: "pgs" | "vobsub";
  target: string;
  engine: "bdsup" | "seconv";
  resolution: "keep" | "1080" | "1440x1080" | "720" | "576" | "480";
  fpsSource: string;
  fpsTarget: string;
  delay: number;
  filter: string;
  palette: "keep" | "create" | "dither";
  fixShort: boolean;
  minTime: number;
  moveY: "none" | "inside" | "outside" | "up" | "down";
  ratio: number;
  moveYOffset: number;
  moveX: "none" | "left" | "right" | "center" | "origin";
  moveXOffset: number;
  cropY: number;
  /** จัดซับชิดล่างให้เส้นฐานเท่ากันหลังแปลง (imgconv/baseline.rs · BUGS ข้อ 983.1) */
  alignBase: boolean;
  alphaThr: number;
  lumLow: number;
  lumHi: number;
  forced: "all" | "only" | "exclude";
  forceAll: "" | "set" | "clear";
  language: string;
  scaleX: number;
  scaleY: number;
  fixInvisible: boolean;
};
export type ImgOut = { files: string[]; images: number; w: number; h: number; bytes: number; warnings: string[] };
export type ImgPreview = {
  total: number;
  index: number;
  w: number;
  h: number;
  start: number;
  end: number;
  forced: boolean;
  graphics: { png: string; x: number; y: number; w: number; h: number }[];
  warnings: string[];
};
export const imgApi = {
  convert: (req: ImgReq) => call<ImgOut>("imgsub_convert", { req }),
  cancel: () => call<void>("imgsub_cancel"),
  tools: () => call<{ bdsupOk: boolean; seconvOk: boolean }>("imgsub_tools"),
  /** ภาพตัวอย่างของผลที่จะได้ ภาพที่ index (เริ่ม 0) */
  preview: (req: ImgReq, index: number) => call<ImgPreview>("imgsub_preview", { req, index }),
};
