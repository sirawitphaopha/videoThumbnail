/* ทางคุยกับฝั่ง Rust ของระบบเฟรม (BUGS ข้อ 170 · src-tauri/src/grab/) */
import { call } from "./core";
import type { Movie } from "./types";
import type { SubDoc } from "./subs";

export type FrameLike = { n: number; ms: number };
export type SavedFrame = { n: number; path: string };
/** ภาพที่บันทึกแล้วของเรื่อง · exists ไฟล์ยังอยู่ · recorded โปรแกรมจดไว้ (ไม่ใช่ = เจอจากชื่อไฟล์ในโฟลเดอร์อย่างเดียว) */
export type SavedOut = { n: number; path: string; exists: boolean; recorded: boolean };
/** ค่าตั้งของภาพเฟรมที่บันทึก (หน้าตั้งค่าหัวข้อเฟรม) */
export type FrameImg = { format: "png" | "jpg" | "webp" | "heic" | "tiff"; quality: number; dirMode: "beside" | "folder"; dir: string };
export const FRAME_IMG_DEFAULT: FrameImg = { format: "png", quality: 92, dirMode: "beside", dir: "" };
/** ตำแหน่งภาพซับรูปบนผืนของซับ */
export type OvGeo = { x: number; y: number; cw: number; ch: number };
export type SaveItem = { n: number; ms: number; ss: number; tSub?: number; cache?: string | null; ov?: OvGeo | null };
export type SaveReq = { movie: string; id: string | null; items: SaveItem[]; dest: "save" | "copy"; ow: number; oh: number; dry?: boolean };
export type SaveOut = { n: number; status: "saved" | "exists" | "copied" | "failed"; path: string | null; w: number; h: number; error: string | null };
export type FullMsg = { done?: number; end?: boolean; dir?: string };

async function channel<T>(on: (m: T) => void) {
  const { Channel } = await import("@tauri-apps/api/core");
  const ch = new Channel<T>();
  ch.onmessage = on;
  return ch;
}

export const grabApi = {
  /** ภาพเล็ก count เฟรมจาก ss ขนาด w × h · job เลขงาน หยุดได้เฉพาะงานนั้น · onThumb ได้ไบต์ JPEG ทีละภาพตามลำดับ · คืนจำนวนที่ส่ง */
  thumbs: async (movie: string, job: number, ss: number, count: number, w: number, h: number, onThumb: (b: ArrayBuffer) => void) =>
    call<number>("grab_thumbs", { movie, job, ss, count, w, h, out: await channel(onThumb) }),
  thumbsStop: (job: number) => call<void>("grab_thumbs_stop", { job }),
  /** ภาพตอนชี้เส้นเวลา t วินาทีของไฟล์ (keyframe ใกล้สุด) เป็น data URL */
  peek: (movie: string, t: number, h: number) => call<string>("grab_peek", { movie, t, h }),
  /** ภาพเต็ม PNG count เฟรมจากเฟรม n0 ลงโฟลเดอร์แคชของรอบ run · on ได้ความคืบหน้า */
  full: async (movie: string, run: string, job: number, ss: number, n0: number, count: number, on: (m: FullMsg) => void) =>
    call<number>("grab_full", { movie, run, job, ss, n0, count, out: await channel(on) }),
  fullStop: (job: number) => call<void>("grab_full_stop", { job }),
  /** ลบแคชนอกช่วง keep หรือทั้งรอบ */
  clean: (run: string, keep: [number, number] | null) => call<number>("grab_clean", { run, keep }),
  /** บันทึกหรือคัดลอกเฟรม · doc ซับข้อความที่เปิดอยู่ · bg ภาพซับรูปของแต่ละเฟรม */
  save: (req: SaveReq, doc: SubDoc | null, bg: (string | null)[] | null) => call<SaveOut[]>("grab_save", { req, doc, bg }),
  saved: (movie: string, id: string | null) => call<SavedOut[]>("grab_saved", { movie, id }),
  dir: (movie: string) => call<string>("grab_dir", { movie }),
  like: (id: string, n: number, ms: number, on: boolean) => call<Movie>("set_frame_like", { id, n, ms, on }),
};

/** เลขงานของคำสั่งแตกภาพ ไม่ซ้ำกันทั้งโปรแกรมจนปิด (หยุดงานหนึ่งไม่ตัดงานอื่นที่รันพร้อมกัน) */
let jobSeq = Math.floor(Date.now() % 1e9);
export const nextGrabJob = () => ++jobSeq;
