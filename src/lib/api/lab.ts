/* ทางคุยของห้องลองค่ากับคะแนนภาพ (src-tauri/src/vencode/lab · compare/score · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 4.2)
   ผลของห้องลองมาทีละช่องทางเหตุการณ์ lab-cell ความคืบหน้ามาทาง venc-progress ช่องเดียวกับงาน encode */
import type { CompareShot } from "./compare";
import { call } from "./core";
import type { EncodeJob, VideoEncodeSpec } from "./vencode";

export type ScoreKind = "ssimulacra2" | "vmaf" | "xpsnr" | "butteraugli";
/** at วินาทีของต้นฉบับ */
export type ScoreSpot = { at: number; value: number };
export type Score = {
  kind: ScoreKind;
  /** null คือวัดไม่ได้ เหตุผลอยู่ why */
  mean: number | null;
  /** ค่าเฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่ง */
  low1: number | null;
  /** ค่าของเฟรมที่แย่สุด */
  min: number | null;
  /** แย่สุดขึ้นก่อน ไม่เกิน 5 จุด */
  worst: ScoreSpot[];
  /** วัดจริงกี่เฟรม */
  frames: number;
  /** ปรับอะไรกับภาพก่อนวัด */
  notes: string[];
  why: string;
};
/** points เรียงตามเวลา จุดหนึ่งแทนหลายเฟรมได้ เก็บค่าที่แย่สุดของช่วงนั้น */
export type ScoreRun = Score & { points: [number, number][] };
/** a ต้นฉบับ b ไฟล์ที่เทียบ · offset ช่องเดียวกับ CompareFile.offset ไม่ส่งคือใช้ที่ Rust รู้ */
export type ScoreAsk = { a: string; b: string; kind: ScoreKind; id: string; offset?: number };

/** from to วินาทีของต้นฉบับ to ไม่รวม · name มีเฉพาะฉากที่จำไว้ */
export type LabScene = {
  why: "dark" | "fast" | "flat" | "saved";
  from: number;
  to: number;
  name: string;
  note: string;
};
/** field ชื่อเดียวกับที่ Rust ใช้ชี้ช่อง เช่น rate.crf params.aq-mode · exe สองรุ่นของตัวเข้ารหัส ว่างคือตัวที่แนบ */
export type LabVary = { field: string; values: string[] } | { exe: [string, string] };
export type LabCell = {
  /** ตรงกับที่ส่งไปทุกตัวอักษร */
  value: string;
  state: "wait" | "work" | "done" | "fail" | "stop";
  /** ไฟล์ลองทุกฉากรวมกัน ภาพอย่างเดียว */
  bytes: number;
  /** ทั้งเรื่องรวมเสียงกับซับ low กับ high คือช่วงที่น่าจะเป็น */
  whole: { bytes: number; low: number; high: number } | null;
  /** เวลาที่คาดว่าทั้งเรื่องจะใช้ */
  seconds: number;
  fps: number;
  /** ลำดับเดียวกับที่ขอ */
  scores: Score[];
  /** หนึ่งภาพต่อหนึ่งฉาก ลำดับเดียวกับฉากที่ส่ง */
  shots: CompareShot[];
  why: string;
};
export type LabAsk = {
  id: string;
  path: string;
  spec: VideoEncodeSpec;
  vary: LabVary;
  scenes: LabScene[];
  scores: ScoreKind[];
  /** ขอบที่ตัด ซับที่ฝัง และแทร็กของเรื่องนั้น ขนาดทั้งเรื่องขึ้นกับของพวกนี้ */
  job: EncodeJob;
};

export const labApi = {
  /** มืด เคลื่อนไหวเร็ว ไล่สีเรียบ · เรื่องสั้นได้น้อยกว่าสามฉาก · cut ช่วงที่ตัดไว้ ฉากอยู่ในช่วงนั้นเท่านั้น */
  scenes: (path: string, cut: EncodeJob["cut"]) => call<LabScene[]>("lab_scenes", { path, cut }),
  /** หยุดเองล้มด้วย kind เป็น cancelled ช่องที่เสร็จแล้วยังใช้ได้ */
  run: (ask: LabAsk) => call<LabCell[]>("lab_run", { ...ask }),
  /** หยุดงานลองหรืองานวัดคะแนน · clear ปิดห้องแล้ว ลบไฟล์ลองของงานนี้ด้วย */
  stop: (id: string, clear = false) => call<void>("lab_stop", clear ? { id, clear } : { id }),
  /** วัดทั้งไฟล์ · คู่ที่อยู่ในชั้นไฟล์ที่แปลง Rust จดผลลงรายการให้เอง */
  score: (ask: ScoreAsk) => call<ScoreRun>("cmp_score", { ...ask }),
};
