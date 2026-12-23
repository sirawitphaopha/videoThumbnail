/* ที่เก็บของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.8 28.10 28.28.5)
   หนังที่เปิด ตารางเวลาเฟรม แทร็ก เวลาที่เล่นถึง โหมดเลือกช่วงกับช่วงที่เลือก · ระดับไฟล์ ไปหน้าอื่นแล้วกลับมาเรื่องเดิม ตำแหน่งเดิม
   การคุม mpv จริง (เปิด วางกรอบ ถามเวลา) อยู่ในหน้า src/pages/watch/useWatch.ts เพราะต้องรู้ตำแหน่งกรอบบนจอ
   ไม่หยุดการอ่านตารางของหน้าแก้ซับ (vid_table_stop หยุดทุกงานอ่านตาราง) เปลี่ยนเรื่องระหว่างอ่านแค่ไม่ใช้ผลเดิม */
import { useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import { inApp, vidApi, type VidTable, type WatchTrack } from "./api";
import { Framerate } from "./vidFrames";
import type { Range } from "../pages/framegrab/grabCalc";
import type { Edge } from "../pages/watch/sceneMarkCalc";
import { dropTrick } from "../pages/watch/peekCache";
import { getGrab } from "./grabJob";
import { usePageActive } from "./pageActive";
import { getWatchPrefs, resumeAt, saveResume } from "./watchPrefs";

export type WatchSt = {
  movie: string | null;
  /** เลขเรื่องบนชั้นวาง · ไฟล์ที่ไม่อยู่บนชั้นวางเป็น null (กดหัวใจไม่ได้) */
  id: string | null;
  table: VidTable | null;
  load: "idle" | "busy" | "ok" | "err";
  err: string;
  /** วินาทีที่อ่านตารางถึงกับความยาว ระหว่างอ่าน */
  readTo: number;
  dur: number;
  tracks: WatchTrack[];
  playing: boolean;
  /** เวลาที่ภาพอยู่ มิลลิวินาทีนับจากเฟรมแรก */
  posMs: number;
  /** เวลาที่จะเปิดหนัง (กลับมาจากหน้าอื่น หรือสั่งให้ดูตรงเฟรม) */
  startMs: number;
  rangeMode: boolean;
  range: Range | null;
  /** จุดเริ่มหรือจุดจบของฉากที่ตั้งไว้จุดเดียว รออีกจุด · ครบแล้วย้ายไปเป็น range (BUGS ข้อ 1112) */
  edge: Edge | null;
  /** ความดังแบบ mpv 0 ถึง 200 */
  volume: number;
  /** ภาพนิ่งตอนมีของทับกรอบ (mpvView.ts) */
  still: string | null;
  /** เฟรมที่ตกตอนเล่นตั้งแต่เปิดไฟล์ (mpv frame-drop-count กับ decoder-frame-drop-count BUGS ข้อ 175.59) */
  drop: number;
  /** เปิดด้วย mpv ไม่ได้ */
  mpvErr: string;
  /** เพิ่มทุกครั้งที่สั่งดูเรื่องเดิมตรงเวลาใหม่ หน้าสั่ง mpv ไปเวลานั้น */
  seekReq: number;
};

let st: WatchSt = {
  movie: null,
  id: null,
  table: null,
  load: "idle",
  err: "",
  readTo: 0,
  dur: 0,
  tracks: [],
  playing: false,
  posMs: 0,
  startMs: 0,
  rangeMode: false,
  range: null,
  edge: null,
  volume: lsNum("watch-vol", 100),
  still: null,
  drop: 0,
  mpvErr: "",
  seekReq: 0,
};
const subs = new Set<() => void>();
export const setWatch = (p: Partial<WatchSt>) => {
  st = { ...st, ...p };
  subs.forEach((f) => f());
};
export const getWatch = () => st;
const follow = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const rest = () => () => {};
/** หน้าที่ซ่อนอยู่ไม่ตามเวลาที่หนังเดิน เปิดหน้ากลับมาได้ค่าล่าสุด · หน้าดูหนังกับหน้าฉากเปิดหนังเรื่องเดียวกันค้างไว้ได้ทั้งคู่ */
export const useWatchSt = () => useSyncExternalStore(usePageActive() ? follow : rest, getWatch);

function lsNum(k: string, d: number) {
  try {
    const v = Number(localStorage.getItem(k));
    return Number.isFinite(v) && localStorage.getItem(k) != null ? v : d;
  } catch {
    return d;
  }
}
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* จำไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */
  }
};

const frCache = new WeakMap<VidTable, Framerate>();
/** ตัวแปลงเวลากับเลขเฟรมของหนังที่เปิด (แบบ Aegisub) */
export function watchRate(t: VidTable | null = st.table): Framerate | null {
  if (!t) return null;
  let f = frCache.get(t);
  if (!f) {
    f = Framerate.times(t.times);
    frCache.set(t, f);
  }
  return f;
}

/** เวลาในไฟล์ (วินาทีนับจาก start_time แบบ mpv) จากเวลานับจากเฟรมแรก และกลับกัน
    ตารางเฟรมยังไม่มา ใช้เวลาของ mpv ตรง ๆ ต่างจากจริงไม่กี่เฟรม หน้าดูหนังใช้ได้ตั้งแต่เริ่มเล่น (BUGS ข้อ 682.2) */
export const fileSec = (t: VidTable | null, ms: number) => Math.max(0, t ? (ms + t.base) / 1000 - t.start : ms / 1000);
export const firstMs = (t: VidTable | null, sec: number) => (t ? sec * 1000 + t.start * 1000 - t.base : sec * 1000);

/** ตารางเฟรมเพิ่งมา หนังยังหยุดอยู่ตรงที่สั่งเปิด ต้องปรับให้ตรงเฟรมไหม · 500 ms กว้างกว่าความคลาดของเวลาคร่าว ๆ */
export const needsExact = (
  s: Pick<WatchSt, "movie" | "table" | "playing" | "posMs" | "startMs">,
  opened: string | null,
) => !!s.table && !!s.movie && opened === s.movie && !s.playing && s.startMs > 0 && Math.abs(s.posMs - s.startMs) < 500;

/* ---------------------------------------------------------------- เปิดหนัง */

/** เปิดหนังในหน้าดูหนัง · startMs เวลาเริ่ม (ดูหนังตรงเฟรมจากหน้าเฟรม) · เรื่องเดิมที่เปิดอยู่แค่ย้ายเวลา */
/** เปิดแล้วเล่นเลย ใช้ครั้งเดียวตอน mpv เปิดไฟล์ (BUGS ข้อ 270 พี่กันสั่ง "เราเปิดเล่นในชั้นหนัง มันควรเช่นเลย ไม่ใช่ต้องกดเล่นเอง") */
let autoPlay = false;
/** อ่านค่าโดยไม่ล้าง · ต้องล้างหลังเปิด mpv สำเร็จจริงเท่านั้น กัน StrictMode เรียก effect ซ้ำแล้วค่าหาย (BUGS ข้อ 651) */
export function peekAutoPlay() {
  return autoPlay;
}
export function clearAutoPlay() {
  autoPlay = false;
}

/** play เปิดแล้วเล่นเลย (กดดูหนังจากชั้นวาง) · ไม่ส่งคือเปิดแล้วหยุดไว้แบบเดิม (หน้าเฟรม คลังภาพ ดูตรงเฟรม) */
export function watchOpen(movie: string, id: string | null = null, startMs = 0, play = false, fromStart = false) {
  remember(movie);
  autoPlay = play;
  if (st.movie === movie && st.load !== "err") {
    // เรื่องเดิมที่ยังเปิดค้าง ไม่ได้สั่งเวลา และไม่ได้สั่งดูตั้งแต่ต้น ดูต่อจากที่ภาพอยู่ตอนนี้
    // เดิมใช้ startMs ที่เป็น 0 กด ต่อจากที่ค้าง บนชั้นวางแล้วหนังย้อนไป 0:00 (BUGS ข้อ 334.1 รายงาน Gemini ข้อ 10)
    if (!startMs && !fromStart) startMs = st.posMs;
    setWatch({ id: id ?? st.id, startMs, posMs: startMs, seekReq: st.seekReq + 1 });
    // เรื่องเดิมเปิดอยู่แล้ว เล่นต่อเลย
    // ออกจากหน้าดูหนังแล้ว mpv ปิดไฟล์ กลับมาเปิดใหม่ จึงคงคำสั่งเล่นเลยไว้ให้รอบเปิดใหม่ใช้ (BUGS ข้อ 271.1)
    if (play) void vidApi.watchPause(false).catch(() => {});
    return;
  }
  // ค่าตั้งการเล่นวิดีโอ จำตำแหน่งเรื่องเดิม เปิดเรื่องใหม่ต่อจากที่ดูค้าง (ไม่ได้สั่งดูตรงเฟรม) ความดังตั้งต้น (BUGS ข้อ 256.1)
  keepResume();
  // ดูตั้งแต่ต้นจากเมนูชั้นวาง ไม่ใช้ตำแหน่งที่จำไว้ (BUGS ข้อ 279)
  if (!startMs && !fromStart) startMs = resumeAt(movie);
  const vp = getWatchPrefs().volume;
  if (vp >= 0) setWatch({ volume: vp });
  // เปลี่ยนเรื่อง ลบภาพตัวอย่างของเรื่องเดิม หน้าเฟรมยังเปิดเรื่องนั้นอยู่ไม่ลบ (BUGS ข้อ 175.72)
  dropTrick(st.movie, getGrab().movie === st.movie);
  setWatch({
    movie,
    id,
    table: null,
    load: "idle",
    err: "",
    readTo: 0,
    dur: 0,
    tracks: [],
    playing: false,
    posMs: startMs,
    startMs,
    range: null,
    edge: null,
    still: null,
    drop: 0,
    mpvErr: "",
  });
  void loadTable();
}

/** จำตำแหน่งที่ดูถึงของเรื่องที่เปิดอยู่ (BUGS ข้อ 256.1) */
function keepResume() {
  if (!st.movie) return;
  // ตารางเฟรมยังไม่มาก็จำ ใช้ความยาวจากไฟล์แทน เดิมปิดก่อนอ่านเวลาครบแล้วไม่จำ (BUGS ข้อ 682.2)
  saveResume(st.movie, st.posMs, st.table ? (st.table.times[st.table.times.length - 1] ?? 0) : st.dur * 1000);
}
// เล่นอยู่จำทุก 5 วินาที โปรแกรมปิดกลางเรื่องก็ยังดูต่อได้
if (inApp)
  setInterval(() => {
    if (st.playing) keepResume();
  }, 5_000);

export function watchClose() {
  keepResume();
  // ปิดหนังแล้วลบภาพตัวอย่างที่ถอดไว้ หน้าเฟรมยังเปิดเรื่องเดียวกันอยู่ไม่ลบ (BUGS ข้อ 175.72 "ถ้าปิดหนังก็ลบเเคชไปเลย เปลือง")
  dropTrick(st.movie, getGrab().movie === st.movie);
  setWatch({
    movie: null,
    id: null,
    table: null,
    load: "idle",
    err: "",
    tracks: [],
    playing: false,
    posMs: 0,
    startMs: 0,
    range: null,
    edge: null,
    still: null,
    drop: 0,
    mpvErr: "",
  });
}

async function loadTable() {
  const movie = st.movie;
  if (!movie) return;
  setWatch({ load: "busy", err: "", readTo: 0 });
  try {
    const t = await vidApi.table(movie);
    if (st.movie === movie) setWatch({ table: t, load: "ok" });
  } catch (e) {
    if (st.movie === movie)
      setWatch({ load: "err", err: String(e) === "stopped" ? "ปุ่มทีละเฟรมยังใช้ไม่ได้ ลองใหม่อีกครั้ง" : String(e) });
  }
}
export const watchRetry = () => {
  if (st.movie && st.load !== "busy") void loadTable();
};

// หน้าโปรแกรมโหลดขึ้นใหม่ (โหมดพัฒนาโหลดหน้าใหม่) mpv ที่เปิดค้างจากหน้าเดิมยังแสดงทับอยู่ ปิดทิ้งก่อนครั้งเดียว (BUGS ข้อ 175.78)
if (inApp) void vidApi.mpvStop(true).catch(() => {});
// โหมดพัฒนาแก้ไฟล์นี้หรือไฟล์ที่มันใช้ ให้โหลดหน้าใหม่ทั้งหน้า ห้ามรันไฟล์นี้ซ้ำในหน้าเดิม ไม่งั้นได้ตัวเก็บสถานะสองชุด
// หน้าจออ่านชุดเก่า ตัวจับเวลาเขียนชุดใหม่ เวลาค้าง 0:00 ภาพดำ ทั้งที่ mpv เล่นอยู่ (BUGS ข้อ 175.99 "เห้นั้มยโปรแกรมที่เปิดอยู่มใันเล่นหนังไม่ได้") · ตัวติดตั้งจริงไม่มี import.meta.hot
import.meta.hot?.accept(() => location.reload());

let listening = false;
export function watchListen() {
  if (listening || !inApp) return;
  listening = true;
  void listen<{ movie: string; t: number; dur: number }>("vid-table-progress", (e) => {
    if (e.payload.movie === st.movie && st.load === "busy") setWatch({ readTo: e.payload.t, dur: e.payload.dur });
  });
}

/* ---------------------------------------------------------------- ช่วงที่เลือก */

/** ปิดโหมดแล้วล้างช่วง */
export function setRangeMode(v: boolean) {
  setWatch(v ? { rangeMode: true } : { rangeMode: false, range: null, edge: null });
}
/** ตั้งช่วงใหม่ทั้งช่วง หรือ null ล้างทั้งช่วงและจุดที่ตั้งค้างไว้ */
export const setRange = (r: Range | null) => setWatch({ range: r, edge: null });
export function setVolume(v: number) {
  lsSet("watch-vol", String(v));
  setWatch({ volume: v });
}

/* ---------------------------------------------------------------- เปิดล่าสุด */

const RECENT = "watch-recent";
export function recentWatch(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function remember(p: string) {
  lsSet(RECENT, JSON.stringify([p, ...recentWatch().filter((x) => x.toLowerCase() !== p.toLowerCase())].slice(0, 8)));
}
export function forgetWatch(p: string) {
  lsSet(RECENT, JSON.stringify(recentWatch().filter((x) => x !== p)));
  subs.forEach((f) => f());
}

// ทางลัดให้ตัวตรวจ เฉพาะรุ่นทดสอบ
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __watch: () => st,
    __watchOpen: watchOpen,
    __watchRange: (r: Range | null) => setWatch({ range: r, edge: null, rangeMode: !!r }),
  });
