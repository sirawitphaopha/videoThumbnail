/* ทางคุยกับฝั่ง Rust ของระบบเฟรม (BUGS ข้อ 170 · src-tauri/src/grab/) */
import { call } from "./core";
import type { Movie } from "./types";
import type { SubDoc } from "./subdoc";

/** at เวลาที่กดหัวใจ มิลลิวินาทีนับจาก 1970 ไม่มี = กดก่อนโปรแกรมจดวันที่ (BUGS ข้อ 202.5) */
export type FrameLike = { n: number; ms: number; at?: number };
/** ภาพเคลื่อนไหวที่ทำจากฉาก ไม่มีช่องพวกนี้คือภาพนิ่ง (BUGS ข้อ 1113) */
type Moving = { kind?: "gif" | "webp" | "avif"; seconds?: number; frames?: number };
export type SavedFrame = { n: number; path: string; tag?: string; track?: string; at?: number } & Moving;
/** ภาพที่บันทึกแล้วของเรื่อง · tag ส่วนต่อท้ายของภาพพร้อมซับ (ว่าง = ไม่มีซับ) · exists ไฟล์ยังอยู่ · recorded โปรแกรมจดไว้ (ไม่ใช่ = เจอจากชื่อไฟล์ในโฟลเดอร์อย่างเดียว) */
export type SavedOut = {
  n: number;
  path: string;
  tag: string;
  exists: boolean;
  recorded: boolean;
  at?: number;
} & Moving;
/** ค่าตั้งของภาพเฟรมที่บันทึก (หน้าตั้งค่าหัวข้อเฟรม) · cacheDir โฟลเดอร์แคชภาพเต็ม ว่าง = ในข้อมูลโปรแกรมบนไดรฟ์ C (BUGS ข้อ 170.5 ③) */
/** hdrPick คำตอบของหนัง HDR แต่ละเรื่อง heic หรือ sdr กุญแจคือเลขเรื่องหรือที่อยู่ตัวเล็ก (BUGS ข้อ 170.5 ④) */
export type FrameImg = {
  format: "png" | "jpg" | "webp" | "heic" | "tiff";
  quality: number;
  dirMode: "beside" | "folder";
  dir: string;
  cacheDir: string;
  hdrPick?: Record<string, "heic" | "sdr">;
  /** บีบไฟล์ PNG ด้วย oxipng ภาพเหมือนเดิมทุกพิกเซล ตั้งต้นปิด (BUGS ข้อ 309) */ pngOptimize?: boolean;
  /** หนัง 10 บิตหรือ HDR บันทึก PNG เป็น 16 บิต หนัง HDR ใส่ข้อมูลสี cICP ตั้งต้นเปิด (BUGS ข้อ 482.9) */ png16?: boolean;
  /** ภาพสรุปทั้งเรื่อง คอลัมน์กับแถวตั้งต้น 1 ถึง 10 (BUGS ข้อ 482.10) */ sheetCols?: number;
  sheetRows?: number;
  /** ความกว้างภาพสรุปตั้งต้น 1280 1920 2560 3840 (BUGS ข้อ 487.1) */ sheetWidth?: number;
};
export const FRAME_IMG_DEFAULT: FrameImg = {
  format: "png",
  quality: 92,
  dirMode: "beside",
  dir: "",
  cacheDir: "",
  pngOptimize: false,
  png16: true,
  sheetCols: 4,
  sheetRows: 4,
  sheetWidth: 1920,
};
/** ที่ว่างพอไหม · need ไบต์ที่ต้องใช้รวมสำรอง 2 GB · free ไบต์ที่ว่าง · drive อักษรไดรฟ์ · dir โฟลเดอร์ที่เช็ก (space.rs) */
export type SpaceOut = { ok: boolean; need: number; free: number; drive: string; dir: string };
/** ตำแหน่งภาพซับรูปบนผืนของซับ */
export type OvGeo = { x: number; y: number; cw: number; ch: number };
export type SaveItem = { n: number; ms: number; ss: number; tSub?: number; cache?: string | null; ov?: OvGeo | null };
/** ซับที่วางบนภาพ ใช้ตั้งส่วนต่อท้ายชื่อไฟล์ sub tha (BUGS ข้อ 170.5 ②) · key แทร็ก · lang ภาษาของแทร็กในหนัง · path ไฟล์ซับที่จับคู่ */
export type SubMark = { key: string; lang: string; path: string };
/** format ชนิดไฟล์ของรอบนี้แทนค่าตั้ง · hdr บันทึกเป็น HEIC 10 bit พร้อมข้อมูลสีของหนัง (BUGS ข้อ 170.5 ④) */
export type SaveReq = {
  movie: string;
  id: string | null;
  items: SaveItem[];
  dest: "save" | "copy";
  ow: number;
  oh: number;
  dry?: boolean;
  sub?: SubMark | null;
  format?: string | null;
  hdr?: boolean;
};
/** ข้อมูลสีของภาพในหนัง · hdr หนัง PQ หรือ HLG · deep เกิน 8 บิต (hdr.rs) */
export type ColorInfo = {
  transfer: string;
  primaries: string;
  matrix: string;
  range: string;
  bits: number;
  hdr: boolean;
  deep: boolean;
};
export type SaveOut = {
  n: number;
  status: "saved" | "exists" | "copied" | "failed";
  path: string | null;
  w: number;
  h: number;
  error: string | null;
};
export type FullMsg = { done?: number; end?: boolean; dir?: string };

async function channel<T>(on: (m: T) => void) {
  const { Channel } = await import("@tauri-apps/api/core");
  const ch = new Channel<T>();
  ch.onmessage = on;
  return ch;
}

export const grabApi = {
  /** ภาพเล็ก count เฟรมจาก ss ขนาด w × h · job เลขงาน หยุดได้เฉพาะงานนั้น · onThumb ได้ไบต์ JPEG ทีละภาพตามลำดับ · คืนจำนวนที่ส่ง */
  thumbs: async (
    movie: string,
    job: number,
    ss: number,
    count: number,
    w: number,
    h: number,
    onThumb: (b: ArrayBuffer) => void,
  ) => call<number>("grab_thumbs", { req: { movie, job, ss, count, w, h }, out: await channel(onThumb) }),
  thumbsStop: (job: number) => call<void>("grab_thumbs_stop", { job }),
  /** ภาพตอนชี้เส้นเวลา t วินาทีของไฟล์ (keyframe ใกล้สุด) เป็น data URL */
  /** ภาพตัวอย่างทั้งเรื่องทุก 2 วินาทีที่ถอดล่วงหน้า (BUGS ข้อ 175.71) · ภาพลำดับที่ i อยู่ dirปปปปป.jpg คือวินาทีที่ i × interval นับจากต้นไฟล์ */
  trickStart: (movie: string) => call<TrickInfo>("trick_start", { movie }),
  /** ปิดหนังแล้วลบภาพตัวอย่างที่ถอดไว้ (BUGS ข้อ 175.72) */
  trickDrop: (movie: string) => call<void>("trick_drop", { movie }),
  peek: (movie: string, t: number, h: number) => call<string>("grab_peek", { movie, t, h }),
  /** ภาพเต็ม PNG count เฟรมจากเฟรม n0 ลงโฟลเดอร์แคชของรอบ run · on ได้ความคืบหน้า */
  full: async (
    movie: string,
    run: string,
    job: number,
    ss: number,
    n0: number,
    count: number,
    on: (m: FullMsg) => void,
  ) => call<number>("grab_full", { req: { movie, run, job, ss, n0, count }, out: await channel(on) }),
  fullStop: (job: number) => call<void>("grab_full_stop", { job }),
  /** ลบแคชนอกช่วง keep หรือทั้งรอบ */
  clean: (run: string, keep: [number, number] | null) => call<number>("grab_clean", { run, keep }),
  /** บันทึกหรือคัดลอกเฟรม · doc ซับข้อความที่เปิดอยู่ · bg ภาพซับรูปของแต่ละเฟรม */
  save: (req: SaveReq, doc: SubDoc | null, bg: (string | null)[] | null) =>
    call<SaveOut[]>("grab_save", { req, doc, bg }),
  saved: (movie: string, id: string | null) => call<SavedOut[]>("grab_saved", { movie, id }),
  dir: (movie: string) => call<string>("grab_dir", { movie }),
  /** โฟลเดอร์ของภาพเคลื่อนไหวกับคลิปที่ตัดจากหนังเรื่องนี้ */
  clipsDir: (movie: string) => call<string>("grab_clips_dir", { movie }),
  /** เรื่องอื่นบนชั้นวางที่ภาพเฟรมจะลงโฟลเดอร์เดียวกับหนังเรื่องนี้ (ชื่อซ้ำ บันทึกไม่ได้ · BUGS ข้อ 170.5 ①) */
  clash: (movie: string) => call<string[]>("grab_clash", { movie }),
  /** ที่ว่างก่อนแตกเฟรม (target cache แคชภาพเต็ม) หรือก่อนบันทึก (save โฟลเดอร์ที่เก็บภาพของหนัง) · frames จำนวนภาพ w × h ขนาดภาพ · deep ภาพ 16 บิต */
  color: (movie: string) => call<ColorInfo>("grab_color", { movie }),
  /** ภาพสรุปทั้งเรื่อง ภาพเล็ก count ภาพกว้าง width จุด กระจายทั้งเรื่อง (AUDIT ข้อ 85 · BUGS ข้อ 482.10) */
  sheetFrames: (movie: string, count: number, width: number) =>
    call<{ duration: number; frames: { t: number; data: string }[] }>("grab_sheet_frames", { movie, count, width }),
  /** เขียนภาพสรุปที่ประกอบแล้ว (data URL) ลงโฟลเดอร์ภาพเฟรมของเรื่อง คืนที่อยู่ไฟล์ */
  sheetSave: (movie: string, data: string, cols: number, rows: number) =>
    call<string>("grab_sheet_save", { movie, data, cols, rows }),
  space: (target: "cache" | "save", movie: string | null, frames: number, w: number, h: number, deep: boolean) =>
    call<SpaceOut>("grab_space", { target, movie, frames, w, h, deep }),
  like: (id: string, n: number, ms: number, on: boolean) => call<Movie>("set_frame_like", { id, n, ms, on }),
};

/** ต้นข้อความผิดพลาดของ grab_save ตอนชื่อหนังชนกับเรื่องอื่น ตามด้วยที่อยู่ของเรื่องที่ชนบรรทัดละเรื่อง (save.rs CLASH) */
export const CLASH = "clash:";
export const clashOf = (e: unknown): string[] | null => {
  const s = String(e);
  return s.startsWith(CLASH) ? s.slice(CLASH.length).split("\n").filter(Boolean) : null;
};

/** เลขงานของคำสั่งแตกภาพ ไม่ซ้ำกันทั้งโปรแกรมจนปิด (หยุดงานหนึ่งไม่ตัดงานอื่นที่รันพร้อมกัน) */
let jobSeq = Math.floor(Date.now() % 1e9);
export const nextGrabJob = () => ++jobSeq;

/** ภาพตัวอย่างทั้งเรื่องที่ถอดล่วงหน้า (BUGS ข้อ 175.71) */
/** times เวลาของภาพที่ถอดแล้ว มิลลิวินาทีนับจากต้นไฟล์ เรียงน้อยไปมาก ชื่อไฟล์คือเวลานั้น (BUGS ข้อ 175.101) */
/** times เวลาของคีย์เฟรมที่ถอดแล้ว (มิลลิวินาที) · exact เวลาของภาพตรงฉากในโฟลเดอร์ x เฟรมแรกของทุกช่วง 2 วินาที · exactDone ถอดภาพตรงฉากครบ (BUGS ข้อ 177.2) */
export type TrickInfo = {
  movie: string;
  dir: string;
  times: number[];
  done: boolean;
  exact: number[];
  exactDone: boolean;
};
