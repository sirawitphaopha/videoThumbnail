/* จุดเปลี่ยนฉากของหน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170 ขั้น 7 · ROADMAP 28.25.3 28.25.4 28.27.1)
   ใช้ keyframe ในตัวหนังก่อน (อ่านมากับตารางเฟรม เร็ว แต่คลาดบ้าง) · ปุ่มหาแบบละเอียดกดแล้วรันตรงนั้น (vid_scenes ตัวกรอง scdet ถอดภาพทั้งเรื่อง ช้า หยุดได้)
   ผลแบบละเอียดจำไว้ในเครื่องต่อไฟล์ (ที่อยู่ ขนาด เวลาแก้ไฟล์จากรหัสตาราง) เปิดครั้งหน้าไม่ต้องหาใหม่ */
import { useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";
import { inApp, vidApi, type VidTable } from "./api";

type SceneSt = { busy: string | null; t: number; dur: number; err: string; ver: number };
let st: SceneSt = { busy: null, t: 0, dur: 0, err: "", ver: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<SceneSt>) => {
  st = { ...st, ...p };
  subs.forEach((f) => f());
};
export const useSceneSt = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => st,
  );

const KEY = "scenes-v1";
function load(): Record<string, number[]> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
function save(m: Record<string, number[]>) {
  // จำไม่เกิน 30 เรื่อง เรื่องเก่าสุดออกก่อน
  const ks = Object.keys(m);
  while (ks.length > 30) delete m[ks.shift()!];
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* เต็ม ใช้ได้ถึงปิดโปรแกรม */
  }
}

/** จุดเปลี่ยนฉากแบบละเอียดที่หาไว้แล้วของตารางนี้ · ยังไม่เคยหา = null */
export const preciseOf = (t: VidTable | null) => (t ? (load()[t.key] ?? null) : null);
/** จุดเปลี่ยนฉากที่ใช้ตอนนี้ แบบละเอียดถ้ามี ไม่งั้น keyframe ในหนัง · เลขเฟรมแรกของแต่ละฉาก เรียงน้อยไปมาก */
export function scenesOf(t: VidTable | null): { list: number[]; precise: boolean } {
  const p = preciseOf(t);
  return p ? { list: p, precise: true } : { list: t?.keys ?? [], precise: false };
}

let listening = false;
/** หาจุดเปลี่ยนฉากแบบละเอียดของหนังเรื่องนี้ */
export async function findScenes(movie: string, t: VidTable) {
  if (st.busy) return;
  if (!listening && inApp) {
    listening = true;
    void listen<{ movie: string; t: number; dur: number }>("vid-scenes-progress", (e) => {
      if (e.payload.movie === st.busy) set({ t: e.payload.t, dur: e.payload.dur });
    });
  }
  set({ busy: movie, t: 0, dur: t.duration, err: "" });
  try {
    const list = await vidApi.scenes(movie);
    const m = load();
    m[t.key] = [0, ...list.filter((n) => n > 0)];
    save(m);
    set({ busy: null, ver: st.ver + 1 });
  } catch (e) {
    set({ busy: null, err: String(e) === "stopped" ? "" : String(e) });
  }
}
export const stopScenes = () => {
  void vidApi.scenesStop().catch(() => {});
};

/** ฉากก่อนหน้าหรือถัดไปจากเฟรม n */
export function sceneStep(list: number[], n: number, dir: 1 | -1): number | null {
  if (dir > 0) return list.find((x) => x > n) ?? null;
  let prev: number | null = null;
  for (const x of list) {
    if (x < n) prev = x;
    else break;
  }
  return prev;
}

/** ดูดเฟรม n เข้าหาจุดเปลี่ยนฉากที่ห่างไม่เกิน near เฟรม (28.25.3 แบบ 10.3) */
export function snapTo(list: number[], n: number, near: number): number {
  let best = n,
    d = near + 1;
  for (const x of list) {
    const k = Math.abs(x - n);
    if (k < d) {
      d = k;
      best = x;
    }
    if (x > n + near) break;
  }
  return d <= near ? best : n;
}
