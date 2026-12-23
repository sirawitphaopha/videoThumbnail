/* ทางคุยของระบบ encode (src-tauri/src/vencode) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md */
import { call } from "./core";

/** ค่าตั้งของระบบ encode ช่อง encode ใน settings.json */
export type EncodeSet = {
  /** โฟลเดอร์เก็บไฟล์ที่แปลง ว่างคือยังไม่เคยเลือก */
  dir: string;
  /** ทำพร้อมกันกี่เรื่อง 1 ถึง 8 */
  jobs: number;
  /** idle ให้โปรแกรมอื่นใช้เครื่องก่อน · normal แบ่งเครื่องเท่ากับงานอื่นของโปรแกรม */
  priority: "idle" | "normal";
};
export const ENCODE_SET_DEFAULT: EncodeSet = { dir: "", jobs: 1, priority: "idle" };

/* ค่าที่ตั้งของงาน encode ตรงกับ src-tauri/src/vencode/spec.rs ทุกช่อง · ว่างหรือ 0 คือเท่าต้นฉบับหรือค่าตั้งต้นของตัวเข้ารหัส */
export type EncodeRate = {
  mode: "crf" | "bitrate" | "size" | "lossless" | "fixed";
  crf: number;
  kbps: number;
  passes: number;
  sizeMb: number;
  maxKbps: number;
  bufKbps: number;
};
export type ColorTag = { primaries: string; transfer: string; matrix: string; range: string };
export type VideoSpec = {
  encoder: string;
  rate: EncodeRate;
  bits: number;
  chroma: string;
  params: Record<string, string>;
  extra: string;
  hdr: "keep" | "sdr";
  keysAtChapters: boolean;
  color: ColorTag;
};
export type PictureSpec = { short: number; aspect: string; aspectFit: string };
export type AudioRule = { mode: "copy" | "convert" | "none"; alsoCopy: boolean; spec: import("./av").EncodeSpec };
export type VideoEncodeSpec = {
  container: string;
  video: VideoSpec;
  picture: PictureSpec;
  audio: AudioRule;
  subs: boolean;
  chapters: boolean;
  fonts: boolean;
  cover: boolean;
};
export type TrackPick = { stream: number; keep: boolean; audio: AudioRule | null };
export type EncodeJob = {
  src: string;
  outDir: string;
  name: string;
  spec: VideoEncodeSpec;
  tracks: TrackPick[];
  /** วินาทีเริ่มกับวินาทีจบ ไม่มีคือทั้งเรื่อง */
  cut: [number, number] | null;
};
export type EncodeResult = {
  path: string;
  size: number;
  srcSize: number;
  duration: number;
  frames: number;
  took: number;
  commands: string[];
  encoder: string;
  notes: string[];
};
/** field ชี้ช่องบนหน้าจอ · block คือเริ่มไม่ได้จนกว่าจะแก้ */
export type EncodeProblem = { field: string; block: boolean; text: string };

/** ชื่อ ภาษา และป้ายของแทร็ก */
type TrackTag = { lang: string; title: string; default: boolean };
export type SourceVideo = {
  stream: number;
  codec: string;
  profile: string;
  width: number;
  height: number;
  sar: string;
  rotation: number;
  fps: number;
  avgFps: number;
  vfr: boolean;
  pixFmt: string;
  bits: number;
  chroma: string;
  frames: number | null;
  bitrate: number | null;
  fieldOrder: string;
  primaries: string;
  transfer: string;
  matrix: string;
  range: string;
  /** ว่าง hdr10 hlg pq dv hdr10plus */
  hdr: string;
  mastering: string;
  maxCll: string;
  dv: string;
};
export type SourceAudio = TrackTag & {
  stream: number;
  codec: string;
  profile: string;
  channels: number;
  layout: string;
  rate: number;
  bits: number | null;
  bitrate: number | null;
  duration: number | null;
};
export type SourceSub = TrackTag & { stream: number; codec: string; text: boolean; forced: boolean };
/** ผลอ่านไฟล์ต้นทาง (source.rs SourceInfo) */
export type EncodeSource = {
  path: string;
  name: string;
  size: number;
  duration: number;
  start: number;
  container: string;
  video: SourceVideo;
  audio: SourceAudio[];
  subs: SourceSub[];
  chapters: number;
  fonts: number;
  cover: boolean;
  videos: number;
};

/** ตารางตัวเข้ารหัสกับกล่องไฟล์ (codecs.rs containers.rs) */
export type EncodeCodec = {
  id: string;
  label: string;
  format: string;
  codec: string;
  lib: string;
  /** ยี่ห้อการ์ดจอ ว่างคือซีพียู */
  hardware: string;
  paramsFlag: string | null;
  containers: string[];
  rawExt: string;
  rawWhy: string;
  bits: number[];
  chroma: string[];
  rates: EncodeRate["mode"][];
  crf: { min: number; max: number; default: number; higherIsBetter: boolean };
  /** โหมดที่ตั้งเพดานบิตเรตได้ */
  caps: EncodeRate["mode"][];
  passes: number;
  speedParam: string;
  presets: string[];
  tunes: string[];
  profiles: string[];
  hdr: boolean;
  vfr: boolean;
};
export type EncodeContainer = {
  id: string;
  label: string;
  ext: string;
  audio: string[];
  anyAudio: boolean;
  textSubs: string;
  imageSubs: string[];
  chapters: boolean;
  fonts: boolean;
  cover: boolean;
  vfr: boolean;
};
export type EncodeTable = { codecs: EncodeCodec[]; containers: EncodeContainer[] };
/** ขนาดกับเวลาที่คาดจากการลองจริง · low กับ high คือช่วงที่น่าจะเป็น */
export type EncodeEstimate = { bytes: number; low: number; high: number; fps: number; seconds: number };
/** ชุดตั้งต้นที่มากับโปรแกรม (presets.rs) */
export type EncodePreset = { id: string; group: string; name: string; note: string; spec: VideoEncodeSpec };
/** เหตุการณ์ venc-progress · pct ของทั้งงาน eta วินาทีที่เหลือ */
export type EncodeProgress = {
  id: string;
  step: { phase: string; pct: number; eta: number | null; fps: number | null; bytes: number };
};

export const vencodeApi = {
  source: (path: string) => call<EncodeSource>("venc_source", { path }),
  codecs: () => call<EncodeTable>("venc_codecs"),
  presets: () => call<EncodePreset[]>("venc_presets"),
  /** ค่าที่ใช้ด้วยกันไม่ได้ กับเรื่องที่ควรรู้ก่อนเริ่ม */
  check: (job: EncodeJob) => call<EncodeProblem[]>("venc_check", { job }),
  /** คำสั่งเข้ารหัสภาพแบบคัดลอกไปรันเองได้ บรรทัดละรอบ */
  command: (job: EncodeJob) => call<string>("venc_command", { job }),
  /** ลองเข้ารหัสจริงสี่ช่วง · หยุดด้วย stop เลขงานเดียวกัน */
  estimate: (id: string, job: EncodeJob) => call<EncodeEstimate>("venc_estimate", { id, job }),
  run: (id: string, job: EncodeJob) => call<EncodeResult>("venc_run", { id, job }),
  stop: (id: string) => call<void>("venc_stop", { id }),
};
