/* เก็บผล OCR ลงไฟล์ระหว่างทำ ปิดโปรแกรมแล้วเปิดซับเดิมทำต่อได้ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 172 · ocrwork.rs) */
import { ocrApi } from "../api";
import { getOcrJob, onOcrChange, set, type OcrJob, type OcrRow } from "./state";

/** start วินาทีที่ภาพเริ่ม ไม่มีคืองานที่เก็บไว้ด้วยรุ่น 0.14.9 */
type KeptRow = Pick<OcrRow, "text" | "line" | "edited" | "ok"> & { n: number; done: boolean; start?: number };
export type OcrKept = { at: number; total: number; rows: KeptRow[] };

const EVERY = 3000;

/** ห่อไฟล์ใหม่แล้วเวลาถูกปัดเศษได้ไม่เกินนี้ วินาที */
const ROUNDED = 0.05;

/** ของที่เก็บ · total จำนวนภาพของซับทั้งไฟล์ ใช้เช็กว่ายังเป็นซับเดิม · ยังไม่มีข้อความเลยไม่ต้องเก็บ */
export function pack(j: Pick<OcrJob, "rows" | "total">, at: number): OcrKept | null {
  if (!j.rows.some((r) => r.state === "done")) return null;
  const rows = j.rows.map((r) => ({
    n: r.item.n,
    start: r.item.start,
    done: r.state === "done",
    text: r.text,
    line: r.line,
    edited: r.edited,
    ok: r.ok,
  }));
  return { at, total: j.total, rows };
}

/** ใส่ผลที่เก็บไว้กลับเข้ารายการภาพที่เพิ่งเปิด · gone ลำดับของภาพที่เคยลบออก · จำนวนภาพหรือเวลาไม่ตรงไม่ใช่ซับเดิม คืน null */
export function unpack(rows: OcrRow[], kept: OcrKept | null): { rows: OcrRow[]; gone: number[] } | null {
  if (!kept || kept.total !== rows.length || !Array.isArray(kept.rows)) return null;
  const of = new Map(kept.rows.map((r) => [r.n, r]));
  const other = (r: OcrRow) => {
    const start = of.get(r.item.n)?.start;
    return start !== undefined && Math.abs(start - r.item.start) > ROUNDED;
  };
  if (rows.some(other)) return null;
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
let saving: Promise<void> = Promise.resolve();

function write() {
  if (timer) clearTimeout(timer);
  timer = null;
  const j = getOcrJob();
  if (!j.path || j.opening || j.rows === saved) return;
  const work = pack(j, Date.now());
  if (!work) return;
  saved = j.rows;
  // เก็บไม่ได้งานยังทำต่อได้ รอบหน้าลองใหม่
  saving = ocrApi.workSave(j.path, j.ff, work).then(
    () => {},
    () => {
      saved = null;
    },
  );
}

/** เก็บที่ค้างอยู่เดี๋ยวนี้ ไม่รอครบสามวินาที · เรียกก่อนเปิดซับอื่นและตอนปิดโปรแกรม (BUGS ข้อ 1526) */
export function keepNow() {
  if (timer) write();
}

/** เปลี่ยนเมื่อไหร่ เก็บภายในสามวินาที · อ่านต่อเนื่องก็เก็บทุกสามวินาที ไม่รอให้หยุด */
export function startOcrKeep() {
  onOcrChange(() => {
    if (!timer) timer = setTimeout(write, EVERY);
  });
  window.addEventListener("beforeunload", keepNow);
}

/** ผลที่เก็บไว้ของซับที่เพิ่งเปิด */
export async function takeKept(path: string, ff: number, rows: OcrRow[]) {
  // เปิดซับเดิมกลับทันที ของที่เพิ่งสั่งเก็บต้องลงไฟล์ก่อน
  await saving;
  for (const kept of await ocrApi.workLoad(path, ff).catch(() => [])) {
    const back = unpack(rows, kept);
    if (!back) continue;
    // ฝั่ง Rust ถือลำดับภาพชุดเดียวกัน ลบให้ตรงกันก่อน
    if (back.gone.length) await ocrApi.removeItems(back.gone);
    return { rows: back.rows, at: kept.at };
  }
  return null;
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
