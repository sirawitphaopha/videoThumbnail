/* ค่าตั้งการเล่นวิดีโอของหน้าดูหนัง ตั้งในหน้าตั้งค่าหัวข้อการเล่นวิดีโอ (BUGS ข้อ 256 256.1 พี่กันสั่ง "ทำเลย" ทั้ง 10 ข้อที่แคลร์เสนอ)
   เก็บในเครื่อง (localStorage) แบบ lib/subPrefs.ts · ค่าตั้งต้นเท่าที่หน้าดูหนังทำมาเดิม ผู้ใช้ไม่ตั้งอะไรก็เหมือนเดิม
   ภาษา การ์ดจอ HDR ขนาดซับ ภาพเต็มจอ ส่งให้ mpv ตอนเปิดหนัง (mpv_watch_open ช่อง prefs) · ที่เหลือหน้าดูหนังใช้เอง
   ตำแหน่งที่ดูค้างจำแยกต่อเรื่อง คีย์ movieShelf.watchResume ไม่เกิน 200 เรื่อง */
import { useSyncExternalStore } from "react";

export type WatchPrefs = {
  /** ① ภาษาเสียงที่เลือกก่อน รหัสแบบ mpv เช่น "jpn,ja" · ว่าง = ตามไฟล์ */
  alang: string;
  /** ② ภาษาซับที่เลือกก่อน · ว่าง = ตามไฟล์ · subOff ปิดซับไว้ก่อน */
  slang: string;
  subOff: boolean;
  /** ③ เปิดเรื่องเดิมแล้วเล่นต่อจากที่ดูค้าง */
  resume: boolean;
  /** ④ ความดังตอนเปิดหนัง 0 ถึง 150 · -1 = ใช้ความดังล่าสุด (แบบเดิม) */
  volume: number;
  /** ⑤ ลูกศรซ้ายขวาข้ามทีละกี่วินาที ตั้งต้น 5 เท่า MPC-HC (BUGS ข้อ 1258 เดิม 10) */
  seekSec: number;
  /** ⑥ ความเร็วตอนเปิดโปรแกรม (เดิม 1) */
  speed: number;
  /** ⑦ ถอดรหัสด้วยการ์ดจอ (เดิมเปิด) */
  hwdec: boolean;
  /** ⑧ หนัง HDR ส่งภาพ HDR ให้จอตรง · false แปลงเป็นภาพปกติแบบเดิม */
  hdrPass: boolean;
  /** ⑨ ขนาดซับที่ตัวเล่นแสดง 0.5 ถึง 2 เท่า */
  subScale: number;
  /** ⑩ ภาพเต็มกรอบตัดขอบ · false พอดีกรอบมีขอบดำแบบเดิม */
  fill: boolean;
  /** ⑪ แถบสีเหนือเส้นเวลาบอกฉากที่จำไว้ (BUGS ข้อ 1112) */
  sceneMarks: boolean;
  /** ⑫ เพลงเปิดเพลงปิดของอนิเมะ ไม่หา ขึ้นปุ่มข้ามให้กด หรือข้ามให้เอง (แผน encode ชั้น 6.1 · BUGS ข้อ 1185) */
  songs: "off" | "button" | "auto";
};

export const WATCH_PREFS_DEFAULT: WatchPrefs = {
  alang: "",
  slang: "",
  subOff: false,
  resume: true,
  volume: -1,
  seekSec: 5,
  speed: 1,
  hwdec: true,
  hdrPass: false,
  subScale: 1,
  fill: false,
  sceneMarks: true,
  songs: "button",
};

/** ภาษาที่เลือกได้ รหัสแบบ mpv (ISO 639-2 กับ 639-1 คั่นจุลภาค) */
export const WATCH_LANGS: { value: string; label: string }[] = [
  { value: "", label: "ตามไฟล์" },
  { value: "tha,th", label: "ไทย" },
  { value: "jpn,ja", label: "ญี่ปุ่น" },
  { value: "eng,en", label: "อังกฤษ" },
  { value: "chi,zho,zh", label: "จีน" },
  { value: "kor,ko", label: "เกาหลี" },
];

const KEY = "movieShelf.watchPrefs";
const subs = new Set<() => void>();
function load(): WatchPrefs {
  try {
    return { ...WATCH_PREFS_DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "null") };
  } catch {
    return { ...WATCH_PREFS_DEFAULT };
  }
}
let prefs: WatchPrefs = typeof localStorage === "undefined" ? { ...WATCH_PREFS_DEFAULT } : load();

export const getWatchPrefs = () => prefs;
export function setWatchPrefs(patch: Partial<WatchPrefs>) {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
  }
  subs.forEach((f) => f());
}
export function useWatchPrefs(): WatchPrefs {
  return useSyncExternalStore((f) => {
    subs.add(f);
    return () => subs.delete(f);
  }, getWatchPrefs);
}
/** ค่าที่ส่งให้ mpv ตอนเปิดหนัง */
export const mpvPrefs = (p: WatchPrefs = prefs) => ({
  alang: p.alang,
  slang: p.slang,
  subOff: p.subOff,
  hwdec: p.hwdec,
  hdrPass: p.hdrPass,
  subScale: p.subScale,
  fill: p.fill,
});

/* ---------------------------------------------------------------- ③ ดูต่อจากที่ค้าง */

const RKEY = "movieShelf.watchResume";
type Resume = Record<string, { ms: number; dur: number; at: number }>;
const readR = (): Resume => {
  try {
    return JSON.parse(localStorage.getItem(RKEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
};
/** จำตำแหน่ง · ดูไม่ถึง 10 วินาที หรือเหลือไม่ถึง 30 วินาทีหรือ 5% ของเรื่อง (อันที่สั้นกว่า) ถือว่าดูจบ ลบออก เปิดใหม่เริ่มต้นเรื่อง */
export function saveResume(movie: string | null, ms: number, durMs: number) {
  if (!movie) return;
  const r = readR(),
    k = movie.toLowerCase();
  if (ms < 10_000 || (durMs > 0 && durMs - ms < Math.min(30_000, durMs * 0.05))) delete r[k];
  else r[k] = { ms: Math.round(ms), dur: Math.round(durMs), at: Date.now() };
  const keys = Object.keys(r).sort((a, b) => r[b].at - r[a].at);
  for (const x of keys.slice(200)) delete r[x];
  try {
    localStorage.setItem(RKEY, JSON.stringify(r));
  } catch {
    /* จำไม่ได้ เปิดใหม่เริ่มต้นเรื่อง */
  }
}
/** ตำแหน่งที่ดูค้าง มิลลิวินาที · ปิดค่าตั้งหรือไม่เคยดู คืน 0 */
export function resumeAt(movie: string): number {
  if (!prefs.resume) return 0;
  return readR()[movie.toLowerCase()]?.ms ?? 0;
}
