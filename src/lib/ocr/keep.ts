/* เก็บผล OCR ลงไฟล์ระหว่างทำ ปิดโปรแกรมแล้วเปิดซับเดิมทำต่อได้ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 172 · ocrwork.rs) */
import { ocrApi } from "../api";
import { getOcrJob, onOcrChange, set, type OcrJob, type OcrRow } from "./state";

type KeptRow = Pick<OcrRow, "text" | "line" | "edited" | "ok"> & { n: number; done: boolean };
export type OcrKept = { at: number; total: number; rows: KeptRow[] };

const EVERY = 3000;

/** ของที่เก็บ · total จำนวนภาพของซับทั้งไฟล์ ใช้เช็กว่ายังเป็นซับเดิม · ยังไม่มีข้อความเลยไม่ต้องเก็บ */
export function pack(j: Pick<OcrJob, "rows" | "total">, at: number): OcrKept | null {
  if (!j.rows.some((r) => r.state === "done")) return null;
  const rows = j.rows.map((r) => ({
    n: r.item.n,
    done: r.state === "done",
    text: r.text,
    line: r.line,
    edited: r.edited,
    ok: r.ok,
  }));
  return { at, total: j.total, rows };
}

/** ใส่ผลที่เก็บไว้กลับเข้ารายการภาพที่เพิ่งเปิด · gone ลำดับของภาพที่เคยลบออก · จำนวนภาพไม่ตรงไม่ใช่ซับเดิม คืน null */
export function unpack(rows: OcrRow[], kept: OcrKept | null): { rows: OcrRow[]; gone: number[] } | null {
  if (!kept || kept.total !== rows.length || !Array.isArray(kept.rows)) return null;
  const of = new Map(kept.rows.map((r) => [r.n, r]));
  const gone = rows.flatMap((r, i) => (of.has(r.item.n) ? [] : [i]));
  const back = rows.flatMap((r) => {
    const k = of.get(r.item.n);
    if (!k) return [];
    const { text, line, edited, ok } = k;
    return [k.done ? { ...r, state: "done" as const, text, line, edited, ok } : r];
  });
  return { rows: back, gone };
}

let timer: ReturnType<typeof setTimeout> | null = null;
let saved: OcrRow[] | null = null;

function write() {
  timer = null;
  const j = getOcrJob();
  if (!j.path || j.opening || j.rows === saved) return;
  const work = pack(j, Date.now());
  if (!work) return;
  saved = j.rows;
  // เก็บไม่ได้งานยังทำต่อได้ รอบหน้าลองใหม่
  ocrApi.workSave(j.path, j.ff, work).catch(() => {
    saved = null;
  });
}

/** เปลี่ยนเมื่อไหร่ เก็บภายในสามวินาที · อ่านต่อเนื่องก็เก็บทุกสามวินาที ไม่รอให้หยุด */
export function startOcrKeep() {
  onOcrChange(() => {
    if (!timer) timer = setTimeout(write, EVERY);
  });
}

/** ผลที่เก็บไว้ของซับที่เพิ่งเปิด */
export async function takeKept(path: string, ff: number, rows: OcrRow[]) {
  const kept = await ocrApi.workLoad(path, ff).catch(() => null);
  const back = unpack(rows, kept);
  if (!back || !kept) return null;
  // ฝั่ง Rust ถือลำดับภาพชุดเดียวกัน ลบให้ตรงกันก่อน
  if (back.gone.length) await ocrApi.removeItems(back.gone);
  return { rows: back.rows, at: kept.at };
}

/** ไม่เอาผลเดิม อ่านใหม่ทุกภาพ */
export function dropKept() {
  const j = getOcrJob();
  if (j.running) return;
  set({
    restored: null,
    rows: j.rows.map((r) => ({ ...r, state: "wait", text: "", line: null, edited: false, ok: false, names: [] })),
  });
}
