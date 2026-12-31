/* งาน OCR ซับรูป (แผน OCR ขั้น 10 · ocrjob.rs) เก็บระดับโปรแกรม ไม่ผูกกับหน้า เปลี่ยนหน้าแล้วกลับมา ผล ความคืบหน้า ตัวที่รอสอน อยู่ครบ (แบบ convertJob.ts)
   หน้าจอเดินทีละภาพ Rust อ่านหนึ่งภาพต่อคำสั่ง · หยุดชั่วคราวคือไม่เรียกภาพถัดไป อ่านต่อคือเรียกต่อ · อ่านเฉพาะบรรทัดที่เลือกส่งลำดับมาเอง
   ตัวอ่านแบบเทียบภาพที่เปิดหยุดสอน ได้คำขอสอนแทนผล งานรอคำตอบจากหน้าต่างสอน (answerTeach) แล้วอ่านภาพเดิมซ้ำ แบบ RunNOcrLoop ของ Subtitle Edit
   เปิดถามคำที่ไม่รู้จัก งานรอคำตอบทีละคำ (answerWord) แบบ PromptUnknownWordWindow · ค่าตั้งจำไว้ในเครื่อง */
import { listen } from "@tauri-apps/api/event";
import { inApp, ocrApi, type OcrTeachAnswer, type OcrTeachReq } from "./api";
import { setOcrCfg, setPromptUnknown, setRowText, saveWord, forgetWord, refreshNames } from "./ocr/rows";
import { startOcrKeep } from "./ocr/keep";
import { type OcrWordAnswer, j, patchRow, set, getOcrJob, ocrElapsed } from "./ocr/state";

/* แบ่งเป็น ocr/state.ts (ที่เก็บกลาง) ocr/rows.ts (บรรทัดกับค่าตั้ง) ไฟล์นี้เดินงานอ่านกับรอคำตอบจากหน้าต่าง (BUGS ข้อ 841) */
export * from "./ocr/rows";
export { dropKept } from "./ocr/keep";
export { getOcrJob, ocrElapsed, useOcrJob } from "./ocr/state";
export type { OcrRow } from "./ocr/state";

if (inApp) startOcrKeep();

// ---------------------------------------------------------------- คำตอบจากหน้าต่าง

let teachWait: ((a: OcrTeachAnswer) => void) | null = null;
let askWait: ((a: OcrWordAnswer) => void) | null = null;
let pauseWait: (() => void) | null = null;

/** คำตอบของหน้าต่างสอนตัวอักษร */
export function answerTeach(a: OcrTeachAnswer) {
  const f = teachWait;
  teachWait = null;
  set({ teach: null });
  f?.(a);
}
/** สอนหนึ่งตัวนอกงานอ่าน (เพิ่มคู่ที่ดีกว่าจากหน้าต่างตรวจบรรทัด) · ใช้หน้าต่างสอนตัวอักษรตัวเดิม แล้วส่งคำตอบให้ Rust */
export async function teachOnce(req: OcrTeachReq): Promise<OcrTeachAnswer> {
  const a = await new Promise<OcrTeachAnswer>((res) => {
    teachWait = res;
    set({ teach: req });
  });
  await ocrApi.teach(a, j.cfg);
  return a;
}
/** คำตอบของหน้าต่างคำที่ไม่รู้จัก */
export function answerWord(a: OcrWordAnswer) {
  const f = askWait;
  askWait = null;
  set({ ask: null });
  f?.(a);
}

/** แทนคำทั้งคำในข้อความ (ไม่แทนคำที่เป็นส่วนของคำอื่น) */
function replaceWord(text: string, from: string, to: string) {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`(^|[^\\p{L}\\p{N}'])${esc}(?=$|[^\\p{L}\\p{N}'])`, "gu"), (_, pre) => pre + to);
}

/** ถามคำที่ไม่รู้จักของบรรทัดนี้ทีละคำ · คืน false เมื่อผู้ใช้กดหยุด */
async function askWords(i: number, words: string[]): Promise<boolean> {
  const skipped = new Set<string>();
  for (const w of words) {
    if (skipped.has(w) || !j.rows[i].text.includes(w)) continue;
    const suggestions = await ocrApi.suggest(w).catch(() => [] as string[]);
    const a = await new Promise<OcrWordAnswer>((res) => {
      askWait = res;
      set({ ask: { index: i, word: w, suggestions } });
    });
    switch (a.kind) {
      case "stop":
        return false;
      case "useOnce":
        patchRow(i, { text: replaceWord(j.rows[i].text, w, a.to) });
        break;
      case "changeAll":
        await saveWord("changeAll", w, a.to);
        forgetWord(w);
        patchRow(i, { text: replaceWord(j.rows[i].text, w, a.to) });
        break;
      case "skipOnce":
        skipped.add(w);
        break;
      case "skipAll":
        await saveWord("skipAll", w);
        forgetWord(w);
        skipped.add(w);
        break;
      case "addWord":
        await saveWord("addWord", w);
        forgetWord(w);
        skipped.add(w);
        break;
      case "addName":
        await saveWord("addName", w);
        forgetWord(w);
        skipped.add(w);
        break;
      case "editLine":
        patchRow(i, { text: a.text, edited: true });
        return true;
    }
  }
  return true;
}

// ---------------------------------------------------------------- อ่าน

/** อ่านหนึ่งภาพจนได้ผล · คำขอสอนรอคำตอบแล้วอ่านซ้ำ · คืน false เมื่อผู้ใช้กดหยุดสอน */
async function readOne(i: number): Promise<boolean> {
  for (;;) {
    const r = await ocrApi.read(i, j.cfg);
    if (r.kind === "teach") {
      // กดหยุดไปแล้ว ไม่เปิดหน้าต่างสอนถามอีก ตอบหยุดให้ฝั่ง Rust เอง (AUDIT 2026-12-12 ข้อ 67)
      if (j.stopping) {
        await ocrApi.teach({ kind: "stop" }, j.cfg);
        return false;
      }
      const a = await new Promise<OcrTeachAnswer>((res) => {
        teachWait = res;
        set({ teach: r });
      });
      await ocrApi.teach(a, j.cfg);
      if (a.kind === "stop") return false;
      continue;
    }
    const { kind: _k, ...line } = r;
    void _k;
    // สั่งอ่านบรรทัดนี้เอง ผลใหม่แทนข้อความที่แก้ไว้ (บรรทัดที่อ่านแล้วไม่อยู่ในรอบอ่านทั้งไฟล์ จึงไม่ถูกทับเอง)
    patchRow(i, { state: "done", line, text: line.text, edited: false, ok: false, error: null });
    if (j.promptUnknown && line.unknown.length) return askWords(i, line.unknown);
    return true;
  }
}

/** เริ่มอ่าน · ไม่ส่ง ids อ่านทุกภาพที่ยังไม่ได้อ่าน · ส่ง ids อ่านเฉพาะบรรทัดนั้น (อ่านเฉพาะที่เลือก อ่านซ้ำ)
    กำลังอ่านอยู่แล้ว ภาพที่สั่งต่อท้ายรอบเดิม */
export async function startOcr(ids?: number[]) {
  const want = ids ?? j.rows.map((r, k) => (r.state === "done" ? -1 : k)).filter((k) => k >= 0);
  if (!want.length) return;
  if (j.running) {
    set({ runIds: [...j.runIds, ...want.filter((x) => !j.runIds.includes(x))] });
    return;
  }
  set({
    running: true,
    paused: false,
    stopping: false,
    runIds: want,
    runDone: 0,
    startedAt: Date.now(),
    elapsedMs: 0,
    error: null,
  });
  try {
    for (let n = 0; n < j.runIds.length; n++) {
      if (j.stopping) break;
      if (j.paused) {
        await new Promise<void>((res) => {
          pauseWait = res;
        });
        if (j.stopping) break;
      }
      const i = j.runIds[n];
      if (!j.rows[i]) continue;
      set({ current: i });
      patchRow(i, { state: "work", error: null });
      try {
        const go = await readOne(i);
        if (!go) {
          if (j.rows[i].state === "work") patchRow(i, { state: "wait" });
          set({ stopping: true });
          break;
        }
      } catch (e) {
        // กดหยุดระหว่าง Tesseract อ่านทีละบรรทัด ภาพนั้นกลับเป็นรออ่าน ไม่นับว่าอ่านพลาด (AUDIT 2026-12-12 ข้อ 69)
        patchRow(i, j.stopping ? { state: "wait", error: null } : { state: "fail", error: String(e) });
      }
      set({ runDone: j.runDone + 1 });
    }
  } finally {
    const acc = ocrElapsed();
    for (const [k, r] of j.rows.entries()) if (r.state === "work") patchRow(k, { state: "wait" });
    set({
      running: false,
      paused: false,
      stopping: false,
      current: null,
      startedAt: null,
      elapsedMs: acc,
      teach: null,
      ask: null,
    });
    teachWait = null;
    askWait = null;
    ocrApi.stop().catch(() => {});
    await refreshNames();
  }
}

/** หยุดชั่วคราว · ภาพที่กำลังอ่านอ่านให้จบก่อน แล้วไม่เรียกภาพถัดไป */
export function pauseOcr() {
  if (!j.running || j.paused) return;
  set({ paused: true, elapsedMs: ocrElapsed(), startedAt: null });
}
/** อ่านต่อจากที่หยุดชั่วคราว */
export function resumeOcr() {
  if (!j.running || !j.paused) return;
  set({ paused: false, startedAt: Date.now() });
  const f = pauseWait;
  pauseWait = null;
  f?.();
}
/** หยุดทั้งรอบ · ตัวที่รอสอนหรือคำที่รอถามตอบเป็นหยุด */
export function stopOcr() {
  if (!j.running) return;
  set({ stopping: true });
  // บอกฝั่ง Rust ทันที Tesseract ที่อ่านภาพอยู่ไม่ลองซ้ำต่อ (AUDIT 2026-12-12 ข้อ 69 · เดิมเรียกหลังจบรอบเท่านั้น)
  ocrApi.stop().catch(() => {});
  if (teachWait) answerTeach({ kind: "stop" });
  if (askWait) answerWord({ kind: "stop" });
  if (pauseWait) {
    const f = pauseWait;
    pauseWait = null;
    f();
  }
}

if (inApp) {
  listen<{ path: string; ff: number; percent: number }>("subimg-progress", (e) => {
    if (j.opening && e.payload.path === j.path && e.payload.ff === j.ff) set({ openPercent: e.payload.percent });
  });
}

/** รุ่นทดสอบ ตัวตรวจคุมงานผ่านตัวนี้แทนการกดดรอปดาวน์ทีละชั้น · ตัวจริงไม่มี */
if (import.meta.env.DEV)
  (window as unknown as { __ocrJob: object }).__ocrJob = {
    get: getOcrJob,
    setCfg: setOcrCfg,
    start: startOcr,
    pause: pauseOcr,
    resume: resumeOcr,
    stop: stopOcr,
    answerTeach,
    answerWord,
    setText: setRowText,
    setPrompt: setPromptUnknown,
  };

/** ตรรกะล้วนให้ตัวตรวจเรียกตรง (ไม่แตะ Rust) */
export const __ocrJobLib = { replaceWord };
