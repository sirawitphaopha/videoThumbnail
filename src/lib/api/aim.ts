/* ทางคุยของการตั้งคะแนนให้โปรแกรมหา crf กับหาเรื่องที่แปลงแล้วคุ้ม (src-tauri/src/vencode · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 4.3)
   แต่ละรอบที่ลองมาทางเหตุการณ์ crf-round ความคืบหน้ามาทาง venc-progress ช่องเดียวกับงาน encode หยุดด้วย venc_stop */
import { call } from "./core";
import type { ScoreKind } from "./lab";
import type { EncodeEstimate, EncodeJob } from "./vencode";

/** คะแนนที่ตั้งไว้ ใช้คู่กับ rate.mode score */
export type ScoreAim = { kind: ScoreKind; value: number };
/** หนึ่งค่าที่ลองแล้ว · got เลขที่เอาไปเทียบกับที่ตั้ง คือค่าเฉลี่ยทุกเฟรม เท่ากับ mean · low1 ค่าเฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่ง */
type Tried = { crf: number; got: number; mean: number; low1: number };
/** crf ที่ใช้จริงกับคะแนนของมัน วัดจากฉากที่ลอง ไม่ใช่ทั้งไฟล์ */
export type AimedCrf = Tried & { kind: ScoreKind; target: number };
export type CrfRound = Tried & { round: number };
export type CrfFound = Omit<AimedCrf, "crf"> & {
  /** null คือทำคะแนนที่ตั้งไม่ได้ got เป็นคะแนนสูงสุดที่ได้ เหตุผลอยู่ why */
  crf: number | null;
  /** เรียงตามที่ลอง */
  rounds: CrfRound[];
  /** วินาทีของต้นฉบับ to ไม่รวม */
  scenes: { from: number; to: number }[];
  /** ของทั้งเรื่องที่ crf นี้ */
  estimate: EncodeEstimate | null;
  notes: string[];
  why: string;
};
/** เหตุการณ์ crf-round ส่งทุกรอบที่เสร็จแล้วมาทั้งรายการ */
export type CrfRounds = { id: string; rounds: CrfRound[] };

/** ไบต์ที่น่าจะได้คืน เป็นช่วงเสมอ */
export type WorthGain = { low: number; high: number };
export type WorthRow = {
  /** เลขเรื่องบนชั้น */
  movie: string;
  path: string;
  title: string;
  adult: boolean;
  size: number;
  gain: WorthGain;
  /** เช่น H.264 1080p 18 Mbps */
  why: string;
  thumb: string | null;
};
/** modern เป็นชนิดใหม่อยู่แล้ว · small แปลงแล้วแทบไม่ได้คืน · bad เสียหรืออ่านไม่ได้ · made แปลงไปแล้ว · gone หาไฟล์ไม่เจอ · unknown ข้อมูลไม่ครบ */
export type WorthSkipWhy = "modern" | "small" | "bad" | "made" | "gone" | "unknown";
export type Worth = {
  /** คืนมากสุดขึ้นก่อน */
  rows: WorthRow[];
  /** เรื่องหนึ่งนับเหตุเดียว */
  skipped: { why: WorthSkipWhy; count: number }[];
  /** คิดจากการแปลงเป็นชนิดไหน เช่น H.265 */
  to: string;
  /** ค่ากลางมาจากไฟล์ที่แปลงจริงกี่ไฟล์ 0 คือใช้ตารางที่มากับโปรแกรม */
  real: number;
};

export const aimApi = {
  /** id เลขเรื่องในคิวได้ Rust ใส่ผลให้เรื่องนั้นเอง · หยุดเองล้มด้วย kind เป็น cancelled */
  find: (id: string, job: EncodeJob) => call<CrfFound>("venc_find_crf", { id, job }),
  /** คิดจากข้อมูลที่อ่านไว้แล้ว ไม่เปิดไฟล์หนัง */
  worth: (adult: boolean) => call<Worth>("venc_worth", { adult }),
};
