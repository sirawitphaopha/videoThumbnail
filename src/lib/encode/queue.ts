/* คิวของหน้า encode เก็บระดับโปรแกรม (BUGS ข้อ 1069) · ของจริงอยู่ฝั่ง Rust ที่นี่จำชุดล่าสุดกับความคืบหน้าไว้ให้หน้าจอ
   เปลี่ยนหน้าหรือยังไม่เปิดหน้า encode งานเดินต่อ กลับมาเห็นครบ (แบบ convertJob.ts)
   หน้าจอไม่ตัดสินเองว่าเรื่องไหนอยู่สภาพไหน · ความคืบหน้ามาถี่ แยกที่เก็บ แถวที่ไม่ได้ทำอยู่จึงไม่วาดใหม่ */
import { listen } from "@tauri-apps/api/event";
import { useSyncExternalStore } from "react";
import {
  inApp,
  vencQueueApi,
  type EncodeEdit,
  type EncodeFinished,
  type EncodeItem,
  type EncodeProgress,
  type EncodeQueue,
} from "../api";
import type { CrfRound, CrfRounds } from "../api/aim";
import { keepSame } from "../keepSame";
import { mergeEdit, withEdits } from "./overlay";

export type Step = EncodeProgress["step"];
type View = {
  /** null คือยังไม่ได้คำตอบจาก Rust */
  queue: EncodeQueue | null;
  /** ถามคิวไม่สำเร็จเลย ต่างจากคิวว่าง */
  failed: string | null;
  /** มีเรื่องค้างจากครั้งก่อน รอให้กดทำต่อ */
  resume: boolean;
  /** ผลของรอบที่เพิ่งจบ มีไว้ให้หน้าต่างนับถอยหลัง */
  finished: EncodeFinished | null;
};

let server: EncodeQueue | null = null;
let view: View = { queue: null, failed: null, resume: false, finished: null };
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const put = (patch: Partial<View>) => {
  view = { ...view, ...patch };
  tell();
};

/* ---------- ค่าที่แก้บนจอ ---------- */
/** แก้แล้วยังไม่ได้ส่ง กับส่งแล้วรอคำตอบ */
let held: EncodeEdit | null = null;
let sending: EncodeEdit[] = [];
let timer = 0;
/** มือหยุดนานเท่านี้ค่อยส่ง ลากแถบหนึ่งครั้งเขียนไฟล์คิวครั้งเดียว */
const HOLD_MS = 250;
/** ส่งตามลำดับที่แก้ ชุดหลังห้ามถึงก่อน */
let tail: Promise<void> = Promise.resolve();

const redraw = () => {
  if (!server) return;
  const items = withEdits(server.items, held ? [...sending, held] : sending);
  put({ queue: items === server.items ? server : { ...server, items } });
};

/** ส่งค่าที่แก้ค้างอยู่ให้ถึง Rust ก่อนสั่งอย่างอื่น ไม่งั้นเริ่มด้วยค่าเก่า */
export function flushEdits(): Promise<void> {
  window.clearTimeout(timer);
  if (held) {
    const e = held;
    held = null;
    sending = [...sending, e];
    // ขอคิวใหม่ก่อนเลิกทาบ คำตอบของคำสั่งมาก่อนเหตุการณ์ venc-queue ได้ ไม่งั้นแถบดีดกลับแวบหนึ่ง
    const run = tail
      .then(() => vencQueueApi.set(e))
      .then(() => vencQueueApi.get())
      .then(take);
    const done = () => {
      sending = sending.filter((x) => x !== e);
      redraw();
    };
    tail = run.then(done, (err) => {
      done();
      onEditFail(err);
    });
  }
  return tail;
}
let onEditFail: (e: unknown) => void = () => {};
/** ใครแสดงข้อความตอนแก้ค่าไม่สำเร็จ หน้า encode ตั้งไว้ */
export const setEditFail = (f: (e: unknown) => void) => {
  onEditFail = f;
};

/** แก้ค่าของหลายเรื่อง เห็นบนจอทันที */
export function editItems(e: EncodeEdit) {
  if (!e.ids.length) return;
  const one = mergeEdit(held, e);
  if (!one) void flushEdits();
  held = one ?? e;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flushEdits(), HOLD_MS);
  redraw();
}

/* ---------- ความคืบหน้า ---------- */
let steps: Record<string, Step> = {};
const stepSubs = new Set<() => void>();
const putSteps = (next: Record<string, Step>) => {
  steps = next;
  stepSubs.forEach((f) => f());
};
/** เรื่องที่กำลังลองคาดขนาด ไม่ใช่เรื่องที่กำลังแปลง ใช้ความคืบหน้าช่องเดียวกัน */
const trying = new Set<string>();
export const holdStep = (id: string) => trying.add(id);
export function dropStep(id: string) {
  trying.delete(id);
  const { [id]: _step, ...restSteps } = steps,
    { [id]: _rounds, ...restRounds } = rounds;
  rounds = restRounds;
  putSteps(restSteps);
}
/** รอบที่ลองหา crf ของเรื่องที่กำลังหา ทั้งที่กดเองและที่เป็นขั้นแรกของคิว · Rust ส่งทุกรอบมาทั้งรายการ เอามาแทนของเดิม (แผน encode ชั้น 4.3) */
let rounds: Record<string, CrfRound[]> = {};
const putRounds = (next: Record<string, CrfRound[]>) => {
  rounds = next;
  stepSubs.forEach((f) => f());
};
const NO_ROUNDS: CrfRound[] = [];
export const crfRoundsNow = (id: string) => rounds[id] ?? NO_ROUNDS;

/* ---------- รับจาก Rust ---------- */
/** แถวที่ไม่เปลี่ยนใช้ชิ้นเดิม เทียบด้วยเลขเรื่อง ลำดับที่สลับจึงไม่ทำให้วาดใหม่ทั้งรายการ */
function same(next: EncodeQueue): EncodeQueue {
  const old = new Map((server?.items ?? []).map((x) => [x.id, x]));
  return { ...next, items: next.items.map((x) => keepSame<EncodeItem>(old.get(x.id), x)) };
}
function take(next: EncodeQueue) {
  server = same(next);
  const live = new Set(next.items.filter((x) => x.state === "work").map((x) => x.id));
  const still = <T>(all: Record<string, T>) => Object.entries(all).filter(([id]) => live.has(id) || trying.has(id));
  const left = still(steps),
    tried = still(rounds);
  if (left.length !== Object.keys(steps).length) putSteps(Object.fromEntries(left));
  if (tried.length !== Object.keys(rounds).length) putRounds(Object.fromEntries(tried));
  if (next.running && view.resume) view = { ...view, resume: false };
  redraw();
}

/** รู้เพิ่มเฉพาะบางเรื่อง เช่นอ่านไฟล์เสร็จ · เรื่องที่ยังไม่ขึ้นบนจอมากับคิวทั้งก้อนที่ตามมา */
function learn(items: EncodeItem[]) {
  if (!server) return;
  const fresh = new Map(items.map((x) => [x.id, x]));
  take({ ...server, items: server.items.map((x) => fresh.get(x.id) ?? x) });
}

/** เรื่องที่รออยู่ตั้งแต่ก่อนเปิดโปรแกรมรอบนี้ */
const leftOver = (q: EncodeQueue) =>
  !q.running && q.items.some((x) => x.state === "wait" && x.added < performance.timeOrigin);

let started = false;
async function load() {
  if (started) return;
  started = true;
  if (inApp) {
    // ฟังก่อนถาม คิวที่เปลี่ยนระหว่างรอคำตอบจะได้ไม่หาย
    await Promise.all([
      listen<EncodeQueue>("venc-queue", (e) => take(e.payload)),
      listen<EncodeItem[]>("venc-queue-items", (e) => learn(e.payload)),
      listen<EncodeProgress>("venc-progress", (e) => putSteps({ ...steps, [e.payload.id]: e.payload.step })),
      listen<CrfRounds>("crf-round", (e) => putRounds({ ...rounds, [e.payload.id]: e.payload.rounds })),
      listen<EncodeFinished>("venc-finished", (e) => put({ finished: e.payload })),
    ]).catch(() => []);
  }
  await reload();
}
export async function reload() {
  put({ failed: null });
  try {
    const q = await vencQueueApi.get();
    if (!q) throw new Error("ไม่ได้คำตอบจากโปรแกรม");
    const first = !server;
    take(q);
    if (first && leftOver(q)) put({ resume: true });
  } catch (e) {
    put({ failed: e instanceof Error ? e.message : String(e) });
  }
}
export const hideResume = () => put({ resume: false });
export const clearFinished = () => put({ finished: null });

/* ---------- ให้หน้าจออ่าน ---------- */
const sub = (cb: () => void) => {
  subs.add(cb);
  void load();
  return () => {
    subs.delete(cb);
  };
};
export const useEncodeQueue = () => useSyncExternalStore(sub, () => view);
export const encodeQueueNow = () => view.queue;

const subStep = (cb: () => void) => {
  stepSubs.add(cb);
  return () => {
    stepSubs.delete(cb);
  };
};
/** ความคืบหน้าของเรื่องเดียว เรื่องอื่นขยับไม่วาดใหม่ */
export const useEncodeStep = (id: string | null) =>
  useSyncExternalStore(subStep, () => (id ? (steps[id] ?? null) : null));
/** มีเรื่องที่กำลังทำแบบแบ่งท่อนไหม เปลี่ยนแค่ตอนเริ่มกับตอนจบ ปุ่มที่ใช้จึงไม่วาดใหม่ตามความคืบหน้า */
export const useSplitting = (ids: string[]) =>
  useSyncExternalStore(subStep, () => ids.some((id) => !!steps[id]?.segments));
export const useCrfRounds = (id: string) => useSyncExternalStore(subStep, () => crfRoundsNow(id));
/** ความคืบหน้ารวมของเรื่องที่ทำอยู่ เป็นจำนวนเรื่อง เช่น 1.4 */
export const useWorkingPart = (ids: string[]) =>
  useSyncExternalStore(subStep, () => ids.reduce((n, id) => n + (steps[id]?.pct ?? 0) / 100, 0));
