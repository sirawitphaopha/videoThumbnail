/* ที่เก็บกลางของงาน OCR ซับรูป ชนิดข้อมูล ค่าตั้งที่จำไว้ งานตอนนี้ และวิธีแก้
   แยกจาก ocrJob.ts ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useSyncExternalStore } from "react";
import { type OcrCfg, type OcrItem, type OcrLine, type OcrReason, type OcrSource, type OcrTeachReq } from "../api";

export type OcrRowState = "wait" | "work" | "done" | "fail";
export type OcrRow = {
  item: OcrItem;
  state: OcrRowState;
  /** ข้อความที่ใช้ (ผลอ่านหลังตัวแก้คำ หรือที่ผู้ใช้แก้) */
  text: string;
  /** ผลอ่านล่าสุดจาก Rust · ยังไม่อ่านเป็น null */
  line: OcrLine | null;
  /** ผู้ใช้แก้ข้อความเองแล้ว · อ่านซ้ำไม่ทับเว้นแต่สั่งอ่านบรรทัดนั้นเอง */
  edited: boolean;
  /** ชื่อเดียวกันเขียนสองแบบ คิดจากทั้งไฟล์หลังอ่านจบรอบ */
  names: OcrReason[];
  /** ผู้ใช้กดว่าถูกแล้ว ไม่นับเป็นจุดที่ต้องตรวจ */
  ok: boolean;
  error: string | null;
};
/** คำที่ไม่รู้จักที่รอถาม · ปุ่มตาม PromptUnknownWordWindow ของ Subtitle Edit */
export type OcrAsk = { index: number; word: string; suggestions: string[] };
export type OcrWordAnswer =
  | { kind: "useOnce"; to: string }
  | { kind: "changeAll"; to: string }
  | { kind: "skipOnce" }
  | { kind: "skipAll" }
  | { kind: "addWord" }
  | { kind: "addName" }
  | { kind: "editLine"; text: string }
  | { kind: "stop" };

export type OcrJob = {
  path: string | null;
  ff: number;
  kind: OcrSource["kind"] | null;
  rows: OcrRow[];
  /** จำนวนภาพของซับทั้งไฟล์ รวมที่ลบออกจากงานแล้ว */
  total: number;
  /** ภาพในไฟล์ซับที่เสียจนถอดไม่ได้ ไม่อยู่ใน rows */
  broken: number;
  /** ไฟล์ซับขาดท้าย ภาพหลังจากที่เห็นอ่านไม่ได้ */
  cut: boolean;
  /** ผลที่ทำค้างไว้ถูกนำกลับมาตอนเปิด กี่ภาพ เก็บไว้เมื่อไหร่ (keep.ts) */
  restored: { n: number; at: number } | null;
  opening: boolean;
  openPercent: number;
  openError: string | null;
  running: boolean;
  paused: boolean;
  stopping: boolean;
  /** ลำดับภาพที่สั่งอ่านในรอบนี้ กับจำนวนที่ทำแล้ว */
  runIds: number[];
  runDone: number;
  /** เวลาที่เดินของรอบนี้ · ตอนหยุดชั่วคราวเก็บสะสมไว้ใน elapsedMs */
  startedAt: number | null;
  elapsedMs: number;
  current: number | null;
  teach: OcrTeachReq | null;
  ask: OcrAsk | null;
  cfg: OcrCfg;
  /** ถามคำที่ไม่รู้จักทีละคำระหว่างอ่าน (PromptForUnknownWords ของ Subtitle Edit ค่าตั้งต้นปิด) */
  promptUnknown: boolean;
  error: string | null;
  /** ปุ่มของหน้าต่างคำที่ไม่รู้จักใช้ในงานแล้ว แต่บันทึกลงไฟล์ของผู้ใช้ไม่ได้ (ผู้ช่วยตรวจทาน R13) */
  wordErr: string | null;
};

export const CFG_KEY = "ms.ocrCfg";
export const PROMPT_KEY = "ms.ocrPrompt";
/** ค่าตั้งต้นตรงกับ OcrCfg::default ใน ocrjob.rs · ตัวหลัก PaddleOCR small (แม่นสุดในผลเทียบ ACCA) */
export const DEFAULT_OCR_CFG: OcrCfg = {
  engine: "paddle",
  paddle: { lang: "", size: "small", vertical: "auto", orientation: false },
  tess: { lang: "eng", oem: 3, perLine: false, vertical: "auto" },
  nocrDb: "Latin",
  maxWrong: 25,
  italic: true,
  spacePx: 0,
  lastDitch: false,
  binDb: "Latin",
  binMaxErr: 0.5,
  binSpacePx: 12,
  ownDb: "Thai",
  fallback: false,
  teach: true,
  lines: 60,
  algo: "Random",
  helpers: [],
  prep: {
    cropTransparent: false,
    invert: false,
    binarize: false,
    removeBorders: false,
    borderSize: 2,
    toOneColor: false,
    oneColorThreshold: 128,
    upscaleTo: 0,
  },
  fix: true,
  lang3: "eng",
  dict: "en_US",
  guess: true,
  confMin: 0.9,
  autoBreak: true,
  thaiSeg: "kham",
  breakMax: 43,
};

function loadCfg(): OcrCfg {
  try {
    const v = JSON.parse(localStorage.getItem(CFG_KEY) ?? "null");
    if (v && typeof v.engine === "string") {
      return {
        ...DEFAULT_OCR_CFG,
        ...v,
        paddle: { ...DEFAULT_OCR_CFG.paddle, ...v.paddle },
        tess: { ...DEFAULT_OCR_CFG.tess, ...v.tess },
        prep: { ...DEFAULT_OCR_CFG.prep, ...v.prep },
      };
    }
  } catch {
    /* ใช้ค่าตั้งต้น */
  }
  return DEFAULT_OCR_CFG;
}
function loadPrompt(): boolean {
  try {
    return localStorage.getItem(PROMPT_KEY) === "1";
  } catch {
    return false;
  }
}

/** งานตอนนี้ · ไฟล์อื่นอ่านตรงได้ แก้ผ่าน set กับ patchRow เท่านั้น */
export let j: OcrJob = {
  path: null,
  ff: 0,
  kind: null,
  rows: [],
  total: 0,
  broken: 0,
  cut: false,
  restored: null,
  opening: false,
  openPercent: 0,
  openError: null,
  running: false,
  paused: false,
  stopping: false,
  runIds: [],
  runDone: 0,
  startedAt: null,
  elapsedMs: 0,
  current: null,
  teach: null,
  ask: null,
  cfg: loadCfg(),
  promptUnknown: loadPrompt(),
  error: null,
  wordErr: null,
};
const subs = new Set<() => void>();

export function set(patch: Partial<OcrJob>) {
  j = { ...j, ...patch };
  subs.forEach((f) => f());
}
export function patchRow(i: number, patch: Partial<OcrRow>) {
  set({ rows: j.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
}
/** ฟังทุกครั้งที่งานเปลี่ยน */
export function onOcrChange(f: () => void) {
  subs.add(f);
}
export function getOcrJob() {
  return j;
}
export function useOcrJob() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => j,
  );
}

/** เวลาที่เดินของรอบนี้ (มิลลิวินาที) · หน้าจอเรียกทุกวินาทีเอง */
export function ocrElapsed(now = Date.now()) {
  return j.elapsedMs + (j.startedAt != null ? now - j.startedAt : 0);
}
