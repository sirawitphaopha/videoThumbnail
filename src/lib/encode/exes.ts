/* ตัวเข้ารหัสต้นฉบับที่เพิ่มไว้ กับการลองตัวใหม่ เก็บระดับโปรแกรม (แผน encode ชั้น 3.2)
   ลองอยู่แล้วเปลี่ยนหน้า งานเดินต่อ กลับมาเห็นขั้นล่าสุด · ไม่ผ่านแล้วเหตุผลค้างไว้จนกว่าจะปิดหรือเพิ่มใหม่ */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useSyncExternalStore } from "react";
import { EXE_JOB, inApp, vencExeApi, vencodeApi, type EncodeProgress, type EncoderExe, type ExeItem } from "../api";
import { keepSame } from "../keepSame";
import { problemOf } from "./problem";

export type Trying = { path: string; phase: string; stopping: boolean };
type State = {
  /** null คือยังไม่ได้คำตอบ */
  list: ExeItem[] | null;
  /** ถามรายชื่อไม่สำเร็จ ต่างจากยังไม่เคยเพิ่ม */
  error: string | null;
  trying: Trying | null;
  /** การลองครั้งล่าสุดไม่ผ่าน */
  failed: { path: string; why: string } | null;
};
let state: State = { list: null, error: null, trying: null, failed: null };
const subs = new Set<() => void>();
const put = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};

/* ---------- รายชื่อ ---------- */
let asked = 0;
/** แถวที่เนื้อเท่าเดิมใช้ชิ้นเดิม · ถามซ้อนกันใช้คำตอบของครั้งหลัง */
async function read(): Promise<Partial<State>> {
  const turn = ++asked;
  try {
    const list = (await vencExeApi.list()) ?? [];
    return turn === asked ? { list: keepSame(state.list, list), error: null } : {};
  } catch (e) {
    return turn === asked ? { error: problemOf(e, "อ่านรายชื่อตัวเข้ารหัสไม่ได้").detail.join(" ") } : {};
  }
}
/** Rust ดูแค่ขนาดกับเวลาแก้ไฟล์ ไม่รันตัวไหน จึงถามซ้ำได้บ่อย */
export const refreshExes = async () => put(await read());

const sub = (cb: () => void) => {
  subs.add(cb);
  if (!asked) void refreshExes();
  return () => {
    subs.delete(cb);
  };
};
export const useExes = () => useSyncExternalStore(sub, () => state);

/** ไฟล์ถูกย้ายหรือแทนระหว่างที่โปรแกรมเปิดอยู่ได้ ดูใหม่ทุกครั้งที่กลับมาเห็น · on คือส่วนที่ใช้รายชื่อเปิดอยู่บนจอ */
export function useFreshExes(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const again = () => void refreshExes();
    again();
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, [on]);
}

/* ---------- ลองตัวใหม่ ---------- */
let hearing = false;
async function hear() {
  if (hearing || !inApp) return;
  hearing = true;
  await listen<EncodeProgress>("venc-progress", ({ payload }) => {
    if (payload.id === EXE_JOB && state.trying) put({ trying: { ...state.trying, phase: payload.step.phase } });
  }).catch(() => {
    hearing = false;
  });
}

/** ลองแล้วรับเข้ารายชื่อ · sync อ่านค่าตั้งใหม่ก่อนบอกว่าเสร็จ รายชื่ออยู่ในค่าตั้งก้อนเดียวกับโฟลเดอร์เก็บไฟล์
    หน้าจอที่ยังจำก้อนเก่าแล้วไปเปลี่ยนโฟลเดอร์ จะเขียนทับจนตัวที่เพิ่งเพิ่มหาย */
export async function tryExe(path: string, sync: () => Promise<unknown>): Promise<EncoderExe | null> {
  if (state.trying) return null;
  put({ trying: { path, phase: "กำลังเริ่มลอง", stopping: false }, failed: null });
  await hear();
  let exe: EncoderExe | null = null,
    failed: State["failed"] = null;
  try {
    const got = await vencExeApi.add(path);
    exe = got.exe;
    if (!exe) failed = { path, why: got.why };
  } catch (e) {
    const p = problemOf(e, "ลองตัวเข้ารหัสไม่ได้");
    // กดยกเลิกเอง ไม่ใช่ไม่ผ่าน
    if (p.kind !== "cancelled") failed = { path, why: [p.title, ...p.detail].join("  ") };
  }
  const [next] = await Promise.all([read(), exe && sync()]);
  put({ ...next, trying: null, failed });
  return exe;
}
export async function stopTrying() {
  if (!state.trying || state.trying.stopping) return;
  put({ trying: { ...state.trying, stopping: true } });
  await vencodeApi.stop(EXE_JOB);
}
export const closeFailed = () => put({ failed: null });

export async function removeExe(id: string, sync: () => Promise<unknown>) {
  await vencExeApi.remove(id);
  const [next] = await Promise.all([read(), sync()]);
  put(next);
}

/* ---------- พาไปหน้าตั้งค่า ---------- */
let go: (() => void) | null = null;
/** ตัวที่เปลี่ยนหน้าได้บอกวิธีไว้ที่นี่ หน้าต่างตั้งค่าละเอียดเปิดได้จากหลายหน้า */
export const setExeSettings = (f: (() => void) | null) => {
  go = f;
};
export const openExeSettings = () => go?.();
