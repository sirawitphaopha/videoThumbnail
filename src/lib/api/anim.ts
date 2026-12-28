/* ทางคุยของภาพเคลื่อนไหว GIF WebP AVIF (src-tauri/src/anim · BUGS ข้อ 1113) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 2.3 */
import { call } from "./core";
import type { Burn, Edges, PictureSpec } from "./vencode";

export type AnimKind = "gif" | "webp" | "avif";
export type AnimSpec = {
  kind: AnimKind;
  /** วินาทีแบบ fileSec ของ lib/watchJob.ts · to คือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย */
  from: number;
  to: number;
  width: number;
  /** half ครึ่งหนึ่งของหนัง · same เท่าหนัง · own ใช้ value */
  fps: { mode: "half" | "same" | "own"; value: number };
  /** 0 วนตลอด */
  loop: number;
  speed: number;
  play: "forward" | "back" | "bounce";
  quality: number;
  /** ถึง lossy ใช้กับ GIF เท่านั้น */
  colors: number;
  dither: string;
  motion: number;
  lossy: number;
  lossless: boolean;
  bits: 8 | 10;
  /** ช้าแต่เล็ก */
  effort: number;
  picture: PictureSpec;
  crop: Edges | null;
  burn: Burn | null;
  /** 0 ไม่จำกัด */
  maxKb: number;
};
type Made = { file: string; bytes: number; frames: number; seconds: number };
/** whole ขนาดที่คาดของทั้งช่วง เมื่อลองแค่บางส่วน */
export type AnimTry = Made & { whole: { bytes: number; low: number; high: number } };
/** notes บอกว่าลดอะไรลงเพื่อให้พอดีขนาดที่จำกัด */
export type AnimMade = Made & { notes: string[] };

export const animApi = {
  /** ลองทำไว้เล่นบนจอ sample วินาทีแรกของช่วง ยาวกว่าช่วงคือทั้งช่วง · ส่ง id เดิมซ้ำยกเลิกตัวเก่า */
  try: (path: string, spec: AnimSpec, sample: number, id: string) =>
    call<AnimTry>("anim_try", { path, spec, sample, id }),
  /** ชื่อซ้ำต่อเลขให้เอง */
  make: (path: string, spec: AnimSpec, name: string, id: string) =>
    call<AnimMade>("anim_make", { path, spec, name, id }),
  stop: (id: string) => call<void>("anim_stop", { id }),
};
