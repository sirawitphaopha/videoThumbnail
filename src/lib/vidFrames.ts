/* ภาพหนังทีละเฟรมของหน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 4 · BUGS ข้อ 109)
   ① Framerate แปลงเวลากับเลขเฟรมแบบ Aegisub · ② ตารางเฟรมกับ keyframe ของหนังที่เปิด (อ่านครั้งเดียวต่อไฟล์ ฝั่ง Rust เก็บไว้ในเครื่อง)
   ③ เส้น keyframe จากหนัง จากจุดเปลี่ยนฉากที่หาเอง หรือจากไฟล์ keyframe · ④ ภาพตรงเฟรมพร้อมเก็บภาพใกล้ ๆ ไว้ล่วงหน้า · ⑤ วิดีโอจำลอง
   store ระดับไฟล์ ข้ามหน้าแล้วกลับมาเฟรมเดิม keyframe ชุดเดิมยังอยู่
 */
import { useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import { inApp, vidApi, type VidTable } from "./api";
import { dummyRate, type DummySpec } from "./dummyVideo";
import { Framerate, type FrType } from "./framerate";

export * from "./dummyVideo";
export * from "./framerate";
export * from "./frameShots";

/* ---------------------------------------------------------------- ② ③ store */

export type KeySrc = "movie" | "scenes" | "file";
export type VideoSrc = { kind: "movie"; path: string } | { kind: "dummy"; spec: DummySpec } | { kind: "none" };

type St = {
  /** หนังของเอกสารที่เปิดอยู่ ("" = ไม่มี) */
  movie: string;
  table: VidTable | null;
  load: "idle" | "busy" | "ok" | "err";
  /** วินาทีที่อ่านถึงกับความยาวเรื่อง ระหว่างอ่านตาราง */
  readTo: number;
  dur: number;
  err: string;
  /** keyframe ที่ผู้ใช้เปลี่ยนเอง แยกตามหนัง · ไม่มี = ใช้ keyframe ของหนัง */
  keysBy: Record<string, { src: KeySrc; list: number[]; file?: string }>;
  hideKeys: boolean;
  scene: { busy: boolean; t: number; dur: number; err: string };
  /** เฟรมที่ภาพแสดงอยู่ */
  pos: number | null;
  /** เลือกบรรทัดแล้วภาพไปเวลาเริ่มของบรรทัดเอง (Aegisub ปุ่ม AUTO) */
  auto: boolean;
  /** ขนาดภาพ % · 0 = พอดีกรอบ */
  zoom: number;
  dummy: DummySpec | null;
  /** ผู้ใช้กดปิดวิดีโอ */
  closed: boolean;
};

const ls = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ไม่มีที่เก็บก็ใช้ค่าตั้งต้น */
  }
};

let st: St = {
  movie: "",
  table: null,
  load: "idle",
  readTo: 0,
  dur: 0,
  err: "",
  keysBy: {},
  hideKeys: ls("se-vhidekeys") === "1",
  scene: { busy: false, t: 0, dur: 0, err: "" },
  pos: null,
  auto: ls("se-vauto") !== "0",
  zoom: Number(ls("se-vzoom") ?? 0) || 0,
  dummy: null,
  closed: false,
};
const subs = new Set<() => void>();
function set(p: Partial<St>) {
  st = { ...st, ...p };
  subs.forEach((f) => f());
}
export const getVid = () => st;
export function useVid() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => st,
  );
}

if (inApp) {
  listen<{ movie: string; t: number; dur: number }>("vid-table-progress", (e) => {
    if (e.payload.movie === st.movie && st.load === "busy") set({ readTo: e.payload.t, dur: e.payload.dur });
  });
  listen<{ movie: string; t: number; dur: number }>("vid-scenes-progress", (e) => {
    if (e.payload.movie === st.movie && st.scene.busy)
      set({ scene: { ...st.scene, t: e.payload.t, dur: e.payload.dur } });
  });
}

/** เปิดเอกสารใหม่ · movie หนังที่จับคู่ ("" ไม่มี) · dummy วิดีโอจำลองที่ไฟล์ ASS จำไว้ (ใช้เมื่อไม่มีหนัง) */
export function vidOpen(movie: string, dummy: DummySpec | null) {
  if (st.movie !== movie) {
    if (st.load === "busy") void vidApi.tableStop();
    if (st.scene.busy) void vidApi.scenesStop();
    set({
      movie,
      table: null,
      load: "idle",
      readTo: 0,
      dur: 0,
      err: "",
      pos: null,
      scene: { busy: false, t: 0, dur: 0, err: "" },
    });
  }
  set({ dummy: movie ? null : dummy, closed: false });
  if (movie) void loadTable();
}

async function loadTable() {
  const movie = st.movie;
  if (!movie || st.load === "busy" || st.load === "ok") return;
  set({ load: "busy", err: "", readTo: 0 });
  try {
    const t = await vidApi.table(movie);
    if (st.movie === movie) set({ table: t, load: "ok" });
  } catch (e) {
    if (st.movie !== movie) return;
    const msg = String(e);
    set(msg === "stopped" ? { load: "idle" } : { load: "err", err: msg });
  }
}
export const vidRetry = () => {
  if (st.load !== "busy") {
    set({ load: "idle" });
    void loadTable();
  }
};

/** แหล่งภาพตอนนี้ */
export function vidSrc(s: St = st): VideoSrc {
  if (s.dummy) return { kind: "dummy", spec: s.dummy };
  if (!s.movie || s.closed) return { kind: "none" };
  return { kind: "movie", path: s.movie };
}

const frCache = new WeakMap<object, Framerate>();
/** ตัวแปลงเวลากับเลขเฟรม · ยังอ่านตารางไม่เสร็จหรือไม่มีวิดีโอ = null */
export function vidRate(s: St = st): Framerate | null {
  if (s.dummy) {
    const k = s.dummy as object;
    let f = frCache.get(k);
    if (!f) {
      const r = dummyRate(s.dummy.fps, s.dummy.frames);
      if (!r) return null;
      f = r;
      frCache.set(k, f);
    }
    return f;
  }
  if (!s.table || s.closed) return null;
  let f = frCache.get(s.table);
  if (!f) {
    f = Framerate.times(s.table.times);
    frCache.set(s.table, f);
  }
  return f;
}

/** keyframe ที่ใช้ตอนนี้ เรียงจากน้อยไปมาก · วิดีโอจำลองไม่มี */
export function vidKeys(s: St = st): { src: KeySrc; list: number[]; file?: string } {
  if (s.dummy || !s.movie) return { src: "movie", list: [] };
  return s.keysBy[s.movie] ?? { src: "movie", list: s.table?.keys ?? [] };
}
export const isKey = (list: number[], f: number) => {
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (list[m] < f) lo = m + 1;
    else hi = m;
  }
  return list[lo] === f;
};

export function setKeys(list: number[] | null, src: KeySrc = "file", file?: string) {
  if (!st.movie) return;
  const keysBy = { ...st.keysBy };
  if (list) keysBy[st.movie] = { src, list, file };
  else delete keysBy[st.movie];
  set({ keysBy });
}
export function setHideKeys(v: boolean) {
  lsSet("se-vhidekeys", v ? "1" : "0");
  set({ hideKeys: v });
}
export function setAuto(v: boolean) {
  lsSet("se-vauto", v ? "1" : "0");
  set({ auto: v });
}
export function setZoom(v: number) {
  lsSet("se-vzoom", String(v));
  set({ zoom: v });
}
export function setDummy(d: DummySpec | null) {
  set({ dummy: d, closed: false, pos: d ? 0 : null });
}
export function closeVideo() {
  set({ dummy: null, closed: true, pos: null });
}
export function reopenVideo() {
  set({ closed: false, dummy: null });
  if (st.movie) void loadTable();
}

/** ย้ายภาพไปเฟรม f · ไม่เกินเฟรมสุดท้าย */
export function seek(f: number) {
  const fr = vidRate();
  if (!fr) return;
  const n = Math.max(0, fr.count ? Math.min(fr.count - 1, Math.round(f)) : Math.round(f));
  if (n !== st.pos) set({ pos: n });
}
/** ย้ายภาพไปเวลา ms (JumpToTime ของ Aegisub ค่าตั้งต้นแบบ START) */
export function seekTime(ms: number, type: FrType = "start") {
  const fr = vidRate();
  if (fr) seek(fr.frameAt(ms, type));
}

/** หาจุดเปลี่ยนฉากจริง แล้วใช้เป็นเส้น keyframe */
export async function findScenes() {
  const movie = st.movie;
  if (!movie || st.scene.busy) return;
  set({ scene: { busy: true, t: 0, dur: st.table?.duration ?? 0, err: "" } });
  try {
    const list = await vidApi.scenes(movie);
    if (st.movie !== movie) return;
    set({ scene: { busy: false, t: 0, dur: 0, err: "" } });
    setKeys(list, "scenes");
  } catch (e) {
    if (st.movie !== movie) return;
    const msg = String(e);
    set({ scene: { busy: false, t: 0, dur: 0, err: msg === "stopped" ? "" : msg } });
  }
}
export const stopScenes = () => {
  void vidApi.scenesStop();
};

/* ---------------------------------------------------------------- เวลาแบบ Aegisub บนแถบใต้ภาพ */

/** 0:00:01.542 (GetAssFormatted แบบมิลลิวินาที) */
export function fmtMs(ms: number) {
  const neg = ms < 0,
    a = Math.abs(Math.round(ms));
  const h = Math.floor(a / 3600000),
    m = Math.floor(a / 60000) % 60,
    s = Math.floor(a / 1000) % 60,
    x = a % 1000;
  return `${neg ? "-" : ""}${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(x).padStart(3, "0")}`;
}
/** +0ms หรือ -2900ms */
export const signedMs = (v: number) => `${v >= 0 ? "+" : ""}${Math.round(v)}ms`;

/* ---------------------------------------------------------------- เดินเฟรมแบบคีย์ลัดของ Aegisub (command/video.cpp) */

/** keyframe ถัดไปหรือก่อนหน้า · ไม่มีถัดไปแล้วไปเฟรมสุดท้าย ไม่มีก่อนหน้าไปเฟรม 0 */
export function jumpKeyframe(dir: 1 | -1) {
  const fr = vidRate();
  const pos = st.pos;
  if (!fr || pos == null) return;
  const list = vidKeys().list;
  if (dir > 0) {
    const k = list.find((x) => x > pos);
    seek(k ?? (fr.count ? fr.count - 1 : pos));
    return;
  }
  let k = 0;
  for (const x of list) {
    if (x < pos) k = x;
    else break;
  }
  seek(k);
}

/** ขนาดภาพทีละขั้น 12.5% (Ctrl+บวก Ctrl+ลบ บนแป้นตัวเลข) · จากพอดีกรอบเริ่มที่ขั้นใกล้ขนาดตอนนี้ */
let fitPctNow = 50;
/** กรอบวิดีโอบอกว่าพอดีกรอบตอนนี้กี่เปอร์เซ็นต์ (คีย์ลัดซูมใช้) */
export const setFitPct = (v: number) => {
  fitPctNow = v;
};
export function zoomStep(dir: 1 | -1) {
  const now = st.zoom || Math.max(12.5, Math.round(fitPctNow / 12.5) * 12.5);
  setZoom(Math.min(300, Math.max(12.5, now + dir * 12.5)));
}

// ทางลัดให้ตัวตรวจ เฉพาะรุ่นทดสอบ (check-subcmds.mjs สร้างอัตราเฟรมทดสอบ ดูเฟรมที่แสดง เลื่อนภาพไปเฟรมที่ต้องการ)
if (import.meta.env.DEV)
  (window as unknown as Record<string, unknown>).__vidLib = {
    Framerate,
    get: () => st,
    seek,
    setZoom,
    rate: () => vidRate(),
    keys: () => vidKeys(),
  };
