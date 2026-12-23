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
  /** ต้นฉบับมีจุดเสีย ภาพในไฟล์ใหม่แตกหรือหายตรงนั้น */
  damaged: boolean;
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

/** สภาพของเรื่องในคิว (queue/ ฝั่ง Rust · BUGS ข้อ 1069) · wait รอ work กำลังทำ stop หยุดเอง */
export type EncodeState = "wait" | "work" | "done" | "fail" | "stop";
export type QueueProblem = { kind: string; title: string; detail: string[] };
export type EncodeItem = {
  /** ไม่ซ้ำข้ามการเปิดโปรแกรม */
  id: string;
  /** outDir ว่างคือใช้ค่าตั้ง encode.dir ตอนเริ่ม */
  job: EncodeJob;
  /** รหัสชุด ว่างคือค่าที่ตั้งเอง */
  preset: string;
  presetName: string;
  title: string;
  /** เลขเรื่องบนชั้น */
  movie: string | null;
  adult: boolean;
  state: EncodeState;
  /** ผลอ่านไฟล์ไว้แสดงอย่างเดียว null คือกำลังอ่าน */
  source: EncodeSource | null;
  /** อ่านไฟล์ไม่ได้เพราะอะไร */
  bad: string | null;
  problem: QueueProblem | null;
  result: EncodeResult | null;
  /** ขนาดที่คาด ล้างเมื่อค่าเปลี่ยน */
  estimate: EncodeEstimate | null;
  /** ส่งต้นฉบับลงถังขยะแล้ว */
  trashed: boolean;
  added: number;
  finished: number | null;
};
export type EncodeAfter = "" | "sleep" | "shutdown";
export type EncodeQueue = {
  items: EncodeItem[];
  running: boolean;
  pausing: boolean;
  stopping: boolean;
  /** ไม่จำข้ามการเปิดโปรแกรม */
  after: EncodeAfter;
  /** อ่าน encode-queue.json ไม่ได้เพราะอะไร */
  broken: string | null;
};
export type EncodeAdd = {
  files: import("../encodeBus").EncodeFile[];
  spec: VideoEncodeSpec;
  preset: string;
  presetName: string;
};
export type EncodeEdit = {
  ids: string[];
  spec?: VideoEncodeSpec;
  preset?: string;
  presetName?: string;
  tracks?: TrackPick[];
  name?: string;
};
/** ไดรฟ์ที่เขียนได้ app คือไดรฟ์ที่โปรแกรมอยู่ */
export type EncodeDrive = { root: string; free: number; total: number; app: boolean };
/** ชุดที่พี่กันบันทึกเอง (encode-presets.json) */
export type MyPreset = { id: string; name: string; spec: VideoEncodeSpec };
/** เหตุการณ์ venc-finished ตอนจบคิว · damaged อยู่ใน done แล้ว · saved ไบต์ที่เล็กลงรวม */
export type EncodeFinished = { done: number; failed: number; damaged: number; saved: number; after: EncodeAfter };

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

/** คิวของ Rust หน้าจอแค่แสดงกับสั่ง ผลที่เปลี่ยนมาทางเหตุการณ์ venc-queue */
export const vencQueueApi = {
  get: () => call<EncodeQueue>("venc_queue"),
  /** อ่านไฟล์คิวที่เสียอีกครั้ง · fresh ยังอ่านไม่ได้ก็เก็บไฟล์เดิมไว้ชื่ออื่นแล้วเริ่มคิวใหม่ */
  reopen: (fresh: boolean) => call<void>("venc_queue_reopen", { fresh }),
  /** คืนเลขของเรื่องที่เพิ่มจริง โฟลเดอร์แตกเป็นไฟล์ให้แล้ว */
  add: (a: EncodeAdd) => call<string[]>("venc_queue_add", { ...a }),
  set: (e: EncodeEdit) => call<void>("venc_queue_set", { ...e }),
  /** กฎภาษา รายการว่างคือเก็บหมด · คืนชื่อเรื่องที่ไม่มีเสียงภาษาที่เลือกเลย จึงเก็บเสียงแทร็กแรกไว้ */
  langs: (ids: string[], audio: string[], subs: string[]) => call<string[]>("venc_queue_langs", { ids, audio, subs }),
  remove: (ids: string[]) => call<void>("venc_queue_remove", { ids }),
  move: (id: string, to: number) => call<void>("venc_queue_move", { id, to }),
  retry: (ids: string[]) => call<void>("venc_queue_retry", { ids }),
  clearDone: () => call<void>("venc_queue_clear_done"),
  /** ไม่ส่ง ids คือทุกเรื่องที่รอ · เริ่มไม่ได้ promise ล้มพร้อม QueueProblem */
  start: (ids?: string[]) => call<void>("venc_queue_start", { ids }),
  pause: (on: boolean) => call<void>("venc_queue_pause", { on }),
  /** ไม่ส่ง id คือทั้งคิว */
  stop: (id?: string) => call<void>("venc_queue_stop", { id }),
  after: (kind: EncodeAfter) => call<void>("venc_queue_after", { kind }),
  /** ให้เครื่องหลับหรือปิดจริง หน้าจอนับถอยหลังให้ยกเลิกได้ก่อนเรียก */
  power: (kind: EncodeAfter) => call<void>("venc_power", { kind }),
  trashSource: (id: string) => call<void>("venc_trash_source", { id }),
  drives: () => call<EncodeDrive[]>("venc_drives"),
};

export const myPresetApi = {
  list: () => call<MyPreset[]>("venc_my_presets"),
  save: (p: { id?: string; name: string; spec: VideoEncodeSpec }) => call<MyPreset>("venc_my_preset_save", { ...p }),
  remove: (id: string) => call<void>("venc_my_preset_delete", { id }),
  export: (id: string, path: string) => call<void>("venc_my_preset_export", { id, path }),
  import: (path: string) => call<MyPreset>("venc_my_preset_import", { path }),
};
