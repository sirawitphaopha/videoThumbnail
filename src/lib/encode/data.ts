/* ชุดตั้งต้นกับค่าทุกตัวของตัวเข้ารหัส (BUGS ข้อ 1068) · ไฟล์ใน data/ สร้างด้วย scripts/make-encode-data.mjs ห้ามแก้ด้วยมือ */
import type { VideoEncodeSpec } from "../api/vencode";
import presets from "./data/presets.json";

/** ข้อจำกัดของเว็บปลายทาง เช่น YouTube Shorts ยาวไม่เกิน 180 วินาที */
export type PresetLimit = { on: string; maxSeconds?: number; minFps?: number };
export type EncodePreset = {
  id: string;
  group: string;
  name: string;
  note: string;
  limits?: PresetLimit[];
  spec: VideoEncodeSpec;
};
/** TypeScript เดาชนิดของ params จากไฟล์เป็นรายชื่อช่องตายตัว จึงต้องบอกชนิดเอง · รูปร่างจริงคุมด้วย scripts/check-encode-data.mjs */
export const ENCODE_PRESETS = presets as unknown as EncodePreset[];

/** ok ส่งผ่าน ffmpeg ได้ · own ใช้ตัวเลือกของ ffmpeg ใน ffmpegNote · no ต้องใช้ตัวเข้ารหัสตรง · cli เรื่องไฟล์ ffmpeg ทำเอง · warn ห้ามใช้ */
export type ParamRoute = "ok" | "own" | "no" | "cli" | "warn";
export type EncodeParam = {
  name: string;
  /** ค่าย่อยของ name เช่น deblock มี alpha กับ beta */
  sub?: string;
  group: string;
  default: string;
  range: string;
  what: string;
  tip?: string;
  ffmpeg: ParamRoute;
  ffmpegNote?: string;
};
export type EncoderParams = {
  encoder: string;
  codec: string;
  ffmpegEncoder: string;
  ffmpegParams: string;
  checked: string;
  items: EncodeParam[];
};

/** NVEncC คือ NVIDIA · QSVEncC คือ Intel · VCEEncC คือ AMD */
export type GpuTool = "NVEncC" | "QSVEncC" | "VCEEncC";
export type GpuParam = {
  name: string;
  group: string;
  tools: GpuTool[];
  default: string;
  range: string;
  what: string;
  tip?: string;
  /** ตัวเลือกของ ffmpeg ที่ตรงกันของแต่ละยี่ห้อ ไม่มีคือส่งผ่าน ffmpeg ไม่ได้ */
  ffmpeg?: Partial<Record<GpuTool, string>>;
  subs?: { name: string; what: string; tools: GpuTool[]; default?: string; range?: string }[];
};
export type GpuParams = { tools: GpuTool[]; items: GpuParam[] };

/** ทั้งชุดราวครึ่งล้านตัวอักษร โหลดเฉพาะตัวเข้ารหัสที่เปิดดู */
const FILES = import.meta.glob<EncoderParams | GpuParams>("./data/params/*.json", { import: "default" });
const load = (name: string) => FILES[`./data/params/${name}.json`]?.() ?? Promise.resolve(null);

/** ค่าของตัวเข้ารหัสซีพียู x264 x265 svt-av1 aom rav1e vvenc · ตัวที่ไม่มีไฟล์ค่าได้ null */
export const encoderParams = (encoder: string) => load(encoder) as Promise<EncoderParams | null>;
export const gpuParams = () => load("gpu") as Promise<GpuParams>;
