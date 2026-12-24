/* ทางคุยของระบบ encode (src-tauri/src/vencode) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md */
import type { AimedCrf, CrfFound, ScoreAim } from "./aim";
import { call } from "./core";
import type { ViewSeen, ViewSet } from "../encode/views";
import type { SegmentMode, SegmentRun, SegmentsKept } from "./segments";
import type { EncoderExe } from "./vencExe";

export * from "./vencExe";
export * from "./vencShelf";

/** ค่าตั้งของระบบ encode ช่อง encode ใน settings.json */
export type EncodeSet = {
  /** โฟลเดอร์เก็บไฟล์ที่แปลง ว่างคือยังไม่เคยเลือก */
  dir: string;
  /** ทำพร้อมกันกี่เรื่อง 1 ถึง 8 */
  jobs: number;
  /** idle ให้โปรแกรมอื่นใช้เครื่องก่อน · normal แบ่งเครื่องเท่ากับงานอื่นของโปรแกรม */
  priority: "idle" | "normal";
  /** ตัวเข้ารหัสต้นฉบับที่เพิ่มไว้ Rust เขียนคนเดียว หน้าจอส่งกลับไปเท่าเดิม */
  exes?: EncoderExe[];
  /** ตัวตั้งต้นของแต่ละชนิด ไม่มีหรือว่างคือตัวที่แนบ */
  exeDefault?: Record<string, string>;
};
export const ENCODE_SET_DEFAULT: EncodeSet = { dir: "", jobs: 1, priority: "idle" };

/* ค่าที่ตั้งของงาน encode ตรงกับ src-tauri/src/vencode/spec.rs ทุกช่อง · ว่างหรือ 0 คือเท่าต้นฉบับหรือค่าตั้งต้นของตัวเข้ารหัส */
export type EncodeRate = {
  /** score ตั้งคะแนนแล้วโปรแกรมหา crf ให้ (แผน encode ชั้น 4.3) */
  mode: "crf" | "bitrate" | "size" | "lossless" | "fixed" | "score";
  /** mode เป็น score คือค่าล่าสุดที่ตั้งหรือหาได้ */
  crf: number;
  kbps: number;
  passes: number;
  sizeMb: number;
  maxKbps: number;
  bufKbps: number;
  /** มีเฉพาะตอน mode เป็น score */
  score?: ScoreAim;
};
export type ColorTag = { primaries: string; transfer: string; matrix: string; range: string };
export type VideoSpec = {
  encoder: string;
  rate: EncodeRate;
  bits: number;
  chroma: string;
  params: Record<string, string>;
  extra: string;
  /** hdr10 คือไม่เอา Dolby Vision กับ HDR10+ ไปด้วย */
  hdr: "keep" | "hdr10" | "sdr";
  keysAtChapters: boolean;
  color: ColorTag;
  /** เครื่องเล่นปลายทางใน devices.json ว่างหรือไม่มีคือไม่เจาะจง (BUGS ข้อ 1075) */
  device?: string;
  /** ตัวเข้ารหัสที่เพิ่มเอง ว่างคือตัวที่แนบ · ไม่มีคือชุดของโปรแกรม ใช้ตัวที่ตั้งเป็นค่าตั้งต้น (lib/encode/presets.ts) */
  exe?: string;
};
/** จุดภาพสี่ด้าน ใช้ทั้งขอบที่ตัดและขอบที่เติม */
export type Edges = { top: number; bottom: number; left: number; right: number };
/** แดง เขียว น้ำเงิน ช่องละ -100 ถึง 100 */
export type Rgb = [number, number, number];
export type Corner = "tl" | "tr" | "bl" | "br" | "center";
/** ตัวกรองภาพ ไปกับชุด ค่าตั้งต้นทุกช่องแปลว่าปิด (BUGS ข้อ 1074 · ข้อตกลง 1.3) */
export type PictureFilters = {
  /** แก้สลับเส้น · คืนฟิล์ม · คืนฟิล์มแบบอนิเมะ */
  scan: "" | "deint" | "ivtc" | "ivtcAnime";
  deint: "bwdif" | "yadif" | "nnedi";
  double: boolean;
  onlyMarked: boolean;
  /** value เศษส่วน เช่น 24000/1001 */
  fps: { mode: "" | "cfr" | "cap" | "smooth"; value: string };
  scaler: "lanczos" | "bicubic" | "spline" | "bilinear" | "area";
  enlarge: boolean;
  noise: { kind: "" | "hqdn3d" | "nlmeans" | "bm3d"; level: number };
  deband: number;
  deblock: number;
  sharpen: { kind: "" | "unsharp" | "cas"; level: number };
  chroma: number;
  color: {
    brightness: number;
    contrast: number;
    saturation: number;
    gamma: number;
    temperature: number;
    shadows: Rgb;
    mids: Rgb;
    highs: Rgb;
    gray: boolean;
  };
  lut: string;
  rotate: 0 | 90 | 180 | 270;
  flip: "" | "h" | "v";
  pad: Edges;
  /** วินาที */
  fadeIn: number;
  fadeOut: number;
  dedup: boolean;
  deflicker: boolean;
  deshake: boolean;
  /** size ร้อยละของความกว้างภาพ */
  logo: { path: string; corner: Corner; size: number; alpha: number } | null;
  /** size ร้อยละของความสูงภาพ */
  text: { value: string; corner: Corner; size: number; timecode: boolean } | null;
  /** ตัดให้ได้สัดส่วนแล้วเอาส่วนไหน 0 ซ้าย 1 ขวา */
  aspectX: number;
};
/** filters ไม่มีคือชุดรุ่นก่อนชั้น 1.3 นับว่าปิดทุกตัว */
export type PictureSpec = { short: number; aspect: string; aspectFit: string; filters?: PictureFilters };
/** ฝังซับลงภาพ แทร็กในหนังหรือไฟล์นอก */
export type Burn = { kind: "track"; stream: number } | { kind: "file"; path: string };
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
  /** แบ่งไฟล์ที่ได้ไม่ให้เกินไฟล์ละกี่ MB ไม่มีหรือ 0 คือไฟล์เดียว · MKV เท่านั้น */
  splitMb?: number;
};
/** คุณภาพแยกช่วงเวลา วินาทีของต้นฉบับ · bitrate คือตัวคูณของบิตเรตปกติ */
export type EncodeZone = { from: number; to: number; mode: "qp" | "bitrate"; value: number };
export type TrackPick = { stream: number; keep: boolean; audio: AudioRule | null };
export type EncodeJob = {
  src: string;
  outDir: string;
  name: string;
  spec: VideoEncodeSpec;
  tracks: TrackPick[];
  /** วินาทีเริ่มกับวินาทีจบ ไม่มีคือทั้งเรื่อง */
  cut: [number, number] | null;
  /** ของเรื่องนั้นเรื่องเดียว ไม่ไปกับชุด · จุดภาพของต้นฉบับหลังหมุนตามป้ายในไฟล์ */
  crop?: Edges | null;
  burn?: Burn | null;
  zones?: EncodeZone[];
  /** ป้ายสามมิติกับ 360 องศาที่ตั้งเอง ไม่มีคือตามต้นฉบับ */
  view?: ViewSet;
  /** แบ่งท่อนไหม ไม่มีคือ auto · ไม่ไปกับชุดที่บันทึก (segments.ts) */
  segments?: SegmentMode;
  /** งานจากหน้าฉาก Rust ใส่เอง หน้าจอส่งก้อนเดิมกลับไป */
  scene?: unknown;
};
export type EncodeResult = {
  /** แบ่งไฟล์แล้วคือไฟล์แรก ขนาดก็ของไฟล์แรก ที่เหลืออยู่ rest */
  path: string;
  size: number;
  rest?: { path: string; size: number }[];
  srcSize: number;
  duration: number;
  frames: number;
  /** ต้นฉบับมีจุดเสีย ภาพในไฟล์ใหม่แตกหรือหายตรงนั้น */
  damaged: boolean;
  took: number;
  commands: string[];
  encoder: string;
  notes: string[];
  /** crf ที่โปรแกรมหาให้ ไม่ได้ตั้งคะแนนไม่มี */
  found?: AimedCrf | null;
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
/** ขนาดกับเวลาที่คาดจากการลองจริง · low กับ high คือช่วงที่น่าจะเป็น */
export type EncodeEstimate = { bytes: number; low: number; high: number; fps: number; seconds: number };
/** ชุดตั้งต้นที่มากับโปรแกรม (presets.rs) */
export type EncodePreset = { id: string; group: string; name: string; note: string; spec: VideoEncodeSpec };
/** เหตุการณ์ venc-progress · pct ของทั้งงาน eta วินาทีที่เหลือ */
export type EncodeProgress = {
  id: string;
  step: {
    phase: string;
    pct: number;
    eta: number | null;
    fps: number | null;
    bytes: number;
    /** เรื่องที่ไม่แบ่งท่อนไม่มีช่องนี้ */
    segments?: SegmentRun | null;
  };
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
  /** ขอบดำกับภาพสลับเส้นที่หาให้ null คือยังหาไม่เสร็จหรือหาไม่ได้ */
  look?: EncodeLook | null;
  /** อ่านไฟล์ไม่ได้เพราะอะไร */
  bad: string | null;
  problem: QueueProblem | null;
  result: EncodeResult | null;
  /** ขนาดที่คาด ล้างเมื่อค่าเปลี่ยน */
  estimate: EncodeEstimate | null;
  /** ผลหา crf ที่ยังตรงกับค่าตอนนี้ ล้างเมื่อค่าเปลี่ยน */
  found?: CrfFound | null;
  /** ท่อนที่เก็บไว้ทำต่อ มีเฉพาะเรื่องที่หยุด ล้ม หรือปิดโปรแกรมกลางทาง */
  segments?: SegmentsKept | null;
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
  /** ไม่ส่งคือคงเดิม null คือเลิกใช้ */
  crop?: Edges | null;
  burn?: Burn | null;
  zones?: EncodeZone[];
  view?: ViewSet;
  segments?: SegmentMode;
};
/** ไดรฟ์ที่เขียนได้ app คือไดรฟ์ที่โปรแกรมอยู่ */
export type EncodeDrive = { root: string; free: number; total: number; app: boolean };
/** ชุดที่พี่กันบันทึกเอง (encode-presets.json) */
export type MyPreset = { id: string; name: string; spec: VideoEncodeSpec };
/** เหตุการณ์ venc-finished ตอนจบคิว · damaged อยู่ใน done แล้ว · saved ไบต์ที่เล็กลงรวม */
export type EncodeFinished = { done: number; failed: number; damaged: number; saved: number; after: EncodeAfter };

/** ชิ้นของคำสั่ง ต่อกันตรง ๆ ได้คำสั่งเต็ม · field ว่างคือส่วนที่โปรแกรมใส่เอง */
export type CommandPart = { text: string; field: string };
/** ค่าที่อ่านได้กับที่ใช้ไม่ได้พร้อมเหตุผล จากคำสั่งที่วางหรือค่าที่ฝังในไฟล์ (parse.rs) */
export type ParsedCommand = {
  spec: VideoEncodeSpec;
  taken: { name: string; value: string }[];
  left: { text: string; why: string }[];
  encoder: string;
};
export type EmbeddedCommand = ParsedCommand & { version: string; text: string };
/** ผลลองเข้ารหัสจริงของตัวการ์ดจอในเครื่องนี้ */
export type EncodeGpu = { id: string; ok: boolean; card: string; why: string };

export const vencodeApi = {
  source: (path: string) => call<EncodeSource>("venc_source", { path }),
  codecs: () => call<EncodeTable>("venc_codecs"),
  presets: () => call<EncodePreset[]>("venc_presets"),
  /** ค่าที่ใช้ด้วยกันไม่ได้ กับเรื่องที่ควรรู้ก่อนเริ่ม */
  check: (job: EncodeJob) => call<EncodeProblem[]>("venc_check", { job }),
  /** คำสั่งเข้ารหัสภาพแบบคัดลอกไปรันเองได้ บรรทัดละรอบ */
  command: (job: EncodeJob) => call<string>("venc_command", { job }),
  /** คำสั่งเดียวกับ command แถวละรอบ ตัดเป็นชิ้นให้กดไปที่ช่องได้ */
  commandParts: (job: EncodeJob) => call<{ runs: CommandPart[][] }>("venc_command_parts", { job }),
  /** อ่านคำสั่งของคนอื่น ไม่บอกตัวเข้ารหัสใช้ตัวใน spec */
  parse: (text: string, spec: VideoEncodeSpec) => call<ParsedCommand>("venc_parse", { text, spec }),
  /** ค่าที่ x264 กับ x265 ฝังไว้ในไฟล์ */
  embedded: (path: string) => call<EmbeddedCommand>("venc_embedded", { path }),
  /** ผลจำไว้ตลอดที่เปิดโปรแกรม again คือลองใหม่ */
  gpu: (again: boolean) => call<EncodeGpu[]>("venc_gpu", { again }),
  /** ลองเข้ารหัสจริงสี่ช่วง · หยุดด้วย stop เลขงานเดียวกัน */
  estimate: (id: string, job: EncodeJob) => call<EncodeEstimate>("venc_estimate", { id, job }),
  /** หาขอบดำ ภาพสลับเส้น และจอดำต้นท้าย · หยุดด้วย stop */
  look: (path: string, id: string) => call<EncodeLook>("venc_look", { path, id }),
  /** at วินาทีของต้นฉบับ · เลข id เดิมยกเลิกคำขอก่อนหน้า ตัวเก่าล้มด้วย kind cancelled */
  preview: (job: EncodeJob, at: number, id: string) => call<EncodePreview>("venc_preview", { job, at, id }),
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
