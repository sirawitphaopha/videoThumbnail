/* ผลอ่านไฟล์ต้นทาง ผลที่โปรแกรมหาให้ และตารางตัวเข้ารหัสกับกล่องไฟล์ (source.rs codecs.rs containers.rs · BUGS ข้อ 1065)
   แยกจาก vencode.ts ตอนทำชั้น 5.4 เพราะไฟล์ยาวเกินเกณฑ์ */
import type { ViewSeen } from "../encode/views";
import type { Edges, EncodeRate } from "./vencode";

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
  /** โปรไฟล์ Dolby Vision เช่น 8.1 */
  dv: string;
  /** ชั้นเสริมของโปรไฟล์ 7 mel หรือ fel */
  el: string;
  /** ป้ายสามมิติกับ 360 องศา ว่างคือไม่มี */
  view: ViewSeen;
  /** มี HDR10+ รายฉาก อยู่คู่กับ Dolby Vision ได้ */
  plus: boolean;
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
export type SourceSub = TrackTag & {
  stream: number;
  codec: string;
  text: boolean;
  forced: boolean;
  /** ไม่มีป้าย forced แต่น่าจะใช่ พร้อมเหตุผล */ likely?: string;
};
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

/** ผลที่โปรแกรมหาให้หลังอ่านไฟล์ (venc_look) */
export type EncodeLook = {
  /** null คือมืดทั้งเรื่องจนดูขอบไม่ได้ · sure เท็จคือแต่ละช่วงขอบไม่เท่ากัน ค่าที่ให้คือขอบแคบสุด */
  crop: (Edges & { sure: boolean; samples: number }) | null;
  scan: {
    kind: "progressive" | "interlaced" | "telecine" | "mixed" | "unknown";
    order: "" | "tff" | "bff";
    share: number;
    text: string;
  };
  /** วินาทีจอดำต้นเรื่องกับท้ายเรื่อง */
  black: { start: number; end: number };
};
/** ภาพเฟรมเดียวก่อนกับหลัง เป็นที่อยู่ไฟล์ PNG · width height คือขนาดของไฟล์ใหม่ frame นับในไฟล์ใหม่ */
export type EncodePreview = { before: string; after: string; width: number; height: number; frame: number };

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
  /** step ละเอียดสุดที่มีผลจริง ตัวที่รับเฉพาะจำนวนเต็มได้ 1 */
  crf: { min: number; max: number; default: number; step: number; higherIsBetter: boolean };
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
