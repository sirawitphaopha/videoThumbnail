/* ภาพเล็กตอนชี้เส้นเวลา ที่จำกับคิวถอดภาพ (BUGS ข้อ 175.14 พี่กันบอก "มันควรถอดภาพได้เรียลไทม์กว่านี้")
   เดิมชี้ไปคีย์เฟรมใหม่ทุกครั้งต้องรอ ffmpeg ถอดภาพใหม่ ระหว่างรอกล่องว่าง ลากเร็ว ๆ แล้วภาพไม่ทันเลย
   ① ถอดทีละภาพ จุดที่ชี้ล่าสุดได้ก่อนเสมอ จุดที่ชี้ผ่านไปแล้วไม่ถอด
   ② หน้าต่างเลือกช่วงสั่งถอดล่วงหน้า (คีย์เฟรมรอบช่วงที่เลือก กับจุดกระจายทั้งเรื่อง) ตอนว่าง
   ③ ยังไม่มีภาพตรงจุด ใช้ภาพที่ใกล้ที่สุดที่ถอดไว้แล้วแทนไปก่อน ภาพตรงจุดมาแล้วสลับเอง
   ภาพที่จำไว้ไม่เกิน 600 ภาพ (ภาพละราว 6 ถึง 10 KB) */
import { grabApi, inApp, nextGrabJob, thumbUrl, type TrickInfo } from "../../lib/api";
import { listen } from "@tauri-apps/api/event";

type Job = { movie: string; key: number; t: number; h: number };
const MAX = 600;
const cache = new Map<string, string>();
/** คีย์เฟรมที่มีภาพแล้วของแต่ละเรื่อง เรียงจากน้อยไปมาก ไว้หาภาพที่ใกล้ที่สุด */
const keysOf = new Map<string, number[]>();
const subs = new Set<() => void>();
let want: Job | null = null;
let ahead: Job[] = [];
let busy = false;

const id = (movie: string, key: number) => `${movie}|${key}`;

function store(j: Job, url: string) {
  cache.set(id(j.movie, j.key), url);
  const ks = keysOf.get(j.movie) ?? [];
  let lo = 0, hi = ks.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ks[m] < j.key) lo = m + 1; else hi = m; }
  if (ks[lo] !== j.key) ks.splice(lo, 0, j.key);
  keysOf.set(j.movie, ks);
  if (cache.size > MAX) {
    const old = cache.keys().next().value as string;
    cache.delete(old);
    const [mv, k] = [old.slice(0, old.lastIndexOf("|")), Number(old.slice(old.lastIndexOf("|") + 1))];
    const l = keysOf.get(mv); const i = l?.indexOf(k) ?? -1; if (l && i >= 0) l.splice(i, 1);
  }
  subs.forEach((f) => f());
}

function pump() {
  if (busy) return;
  const j = want ?? ahead.shift();
  if (j === want) want = null;
  if (!j) return;
  if (cache.has(id(j.movie, j.key))) { pump(); return; }
  busy = true;
  grabApi.peek(j.movie, j.t, j.h).then((u) => store(j, u), () => {}).finally(() => { busy = false; pump(); });
}

/** ภาพของคีย์เฟรมนี้ ถ้าถอดไว้แล้ว */
export const cachedPeek = (movie: string, key: number) => cache.get(id(movie, key)) ?? null;

/** ภาพที่ถอดไว้แล้วที่ใกล้คีย์เฟรมนี้ที่สุด */
export function nearestPeek(movie: string, key: number): string | null {
  const ks = keysOf.get(movie);
  if (!ks?.length) return null;
  let lo = 0, hi = ks.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ks[m] < key) lo = m + 1; else hi = m; }
  const cand = [ks[lo - 1], ks[lo]].filter((x) => x != null);
  const best = cand.sort((a, b) => Math.abs(a - key) - Math.abs(b - key))[0];
  return best == null ? null : cachedPeek(movie, best);
}

/** ขอภาพของจุดที่ชี้อยู่ ได้คิวแรก แทนจุดที่ชี้ก่อนหน้าที่ยังไม่ได้ถอด */
export function wantPeek(movie: string, key: number, t: number, h: number) {
  if (cache.has(id(movie, key))) return;
  want = { movie, key, t, h };
  pump();
}

/** ถอดล่วงหน้าตอนว่าง (ต่อท้ายคิว ไม่ซ้ำกับที่มีแล้ว) · รายการใหม่ของเรื่องเดียวกันแทนรายการเดิมที่ยังไม่ได้ถอด */
export function prefetchPeeks(movie: string, items: { key: number; t: number }[], h: number) {
  const seen = new Set<number>();
  ahead = ahead.filter((j) => j.movie !== movie);
  for (const it of items) {
    if (seen.has(it.key) || cache.has(id(movie, it.key))) continue;
    seen.add(it.key);
    ahead.push({ movie, key: it.key, t: it.t, h });
  }
  pump();
}

/** เลิกถอดล่วงหน้าของเรื่องนี้ (ปิดหน้าต่างเลือกช่วง) */
export function stopPrefetch(movie: string) { ahead = ahead.filter((j) => j.movie !== movie); }

// ---------------------------------------------------------------- ภาพตรงทุกเฟรมของเส้นใกล้ช่วงที่เลือก
// (BUGS ข้อ 175.22 พี่กันถาม "ทำไมเเถบนี้เอาเมาส์ชี้เเล้วภาพมันไม่ขึ้นละเอียด" เดิมใช้ภาพคีย์เฟรมเป็นตัวแทน ชี้ตรงไหนระหว่างคีย์เฟรมก็ได้ภาพเดิม)
// ถอดเฟรมต่อกันทั้งช่วงด้วยคำสั่งเดียวกับตารางเฟรม (grab_thumbs ไม่เกิน 1,500 เฟรมต่อครั้ง) เก็บตามเลขเฟรม ชี้ตรงไหนได้ภาพเฟรมนั้น
// ภาพเป็น blob ในหน่วยความจำ เก็บไม่เกิน 3,000 เฟรม (ภาพละราว 4 ถึง 6 KB) เกินแล้วคืนภาพเก่าสุด
const frames = new Map<string, Map<number, string>>();
let fJob = 0, fKey = "", tick = 0;
const FRAME_MAX = 3000;
/** แจ้งภาพใหม่รวมทีละเฟรมจอ ไม่แจ้งทุกภาพที่ไหลมา */
function notifySoon() { if (tick) return; tick = requestAnimationFrame(() => { tick = 0; subs.forEach((f) => f()); }); }

/** ภาพตรงเฟรม n ถ้าถอดไว้แล้ว */
export const framePeek = (movie: string, n: number) => frames.get(movie)?.get(n) ?? null;
/** ภาพตรงเฟรมที่ใกล้ n ที่สุดในระยะ max เฟรม */
export function nearFramePeek(movie: string, n: number, max = 12): string | null {
  const m = frames.get(movie);
  if (!m) return null;
  for (let d = 1; d <= max; d++) { const u = m.get(n - d) ?? m.get(n + d); if (u) return u; }
  return null;
}
/** ถอดเฟรม a ถึง a + count - 1 (ss เวลาที่ ffmpeg ใช้ของเฟรม a) งานเดิมที่ยังไม่จบหยุดก่อน ขอซ้ำช่วงเดิมไม่ถอดใหม่ */
export function loadFramePeeks(movie: string, a: number, count: number, ss: number, w: number, h: number) {
  const key = `${movie}|${a}|${count}`;
  if (key === fKey) return;
  fKey = key;
  if (fJob) void grabApi.thumbsStop(fJob).catch(() => {});
  const job = fJob = nextGrabJob();
  const m = frames.get(movie) ?? new Map<number, string>();
  frames.set(movie, m);
  let i = 0;
  void grabApi.thumbs(movie, job, ss, count, w, h, (b) => {
    if (job !== fJob) return;
    const n = a + i++;
    if (!m.has(n)) {
      m.set(n, URL.createObjectURL(new Blob([b], { type: "image/jpeg" })));
      while (m.size > FRAME_MAX) { const [k, u] = m.entries().next().value as [number, string]; URL.revokeObjectURL(u); m.delete(k); }
    }
    notifySoon();
  }).catch(() => {});
}
/** เลิกถอดเฟรมของเส้นใกล้ช่วงที่เลือก (ปิดหน้าต่างเลือกช่วง) */
export function stopFramePeeks() { if (fJob) void grabApi.thumbsStop(fJob).catch(() => {}); fJob = 0; fKey = ""; }

/** แจ้งเมื่อมีภาพใหม่ */
export function onPeekCached(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }

if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __peekCache: () => ({ size: cache.size, ahead: ahead.length, busy }) });

/* ---------------------------------------------------------------- ภาพตัวอย่างทั้งเรื่องที่ถอดล่วงหน้า (BUGS ข้อ 175.71)
   แบบ Plex กับ Jellyfin เปิดหนังแล้วโปรแกรมถอดภาพทุก 2 วินาทีทั้งเรื่องเบื้องหลังครั้งเดียว เก็บในแคช (grab/trick.rs)
   ชี้ตรงไหนก็หยิบภาพของวินาทีที่ใกล้ที่สุดขึ้นทันที ห่างจากจุดที่ชี้ไม่เกิน 1 วินาที · ยังถอดไม่ถึงตรงนั้นใช้วิธีเดิม */
const tricks = new Map<string, TrickInfo>();
let trickListen = false;
/** เริ่มถอดภาพตัวอย่างทั้งเรื่อง เรียกซ้ำได้ ถอดแล้วไม่ถอดใหม่ */
export function startTrick(movie: string) {
  if (!inApp || tricks.has(movie)) return;
  tricks.set(movie, { movie, dir: "", times: [], done: false, exact: [], exactDone: false });
  if (!trickListen) {
    trickListen = true;
    void listen<TrickInfo>("trick-progress", (e) => { if (tricks.has(e.payload.movie)) { tricks.set(e.payload.movie, e.payload); notifySoon(); } });
  }
  grabApi.trickStart(movie).then((t) => { tricks.set(movie, t); notifySoon(); }, () => { tricks.delete(movie); });
}
/** ภาพตัวอย่างที่เลือกให้จุดนี้ ตัวเดียวที่ทั้ง trickPeek กับ trickTime ใช้ ภาพที่เห็นกับเวลาที่กดจึงเป็นภาพเดียวกันเสมอ (BUGS ข้อ 186) */
function trickPick(movie: string, fileSec: number): { dir: string; ms: number; x: boolean } | null {
  const t = tricks.get(movie);
  if (!t?.dir) return null;
  // คีย์เฟรมที่เวลาใกล้ที่สุดทั้งก่อนและหลังจุดที่ชี้ · หนังบางเรื่องตัดช็อตโดยไม่มีคีย์เฟรมตรงจุดตัด เอาแค่ตัวก่อนหน้าแล้วได้ช็อตก่อนหน้า
  // (shin godzilla ที่ 40:00 คีย์เฟรมก่อนหน้าห่าง 6 วินาทีเป็นคนละช็อต คีย์เฟรมถัดไปห่าง 23 มิลลิวินาที) · ยังถอดไม่ถึงเวลานั้นคืน null ใช้ภาพแบบอื่นแทน (BUGS ข้อ 175.101)
  const ms = Math.max(0, fileSec * 1000);
  // รอบสองถอดทุกเฟรมเก็บเฟรมแรกของทุกช่วง 2 วินาที ห่างจากจุดที่ชี้ไม่เกินราว 1 วินาที ไม่ขึ้นกับว่าคีย์เฟรมอยู่ตรงไหน ถอดมาถึงแล้วใช้ภาพนี้ก่อน (BUGS ข้อ 177.2)
  const xi = nearestTime(t.exact, ms, t.exactDone);
  if (xi !== null) return { dir: t.dir, ms: t.exact[xi], x: true };
  const i = nearestTime(t.times, ms, t.done);
  return i === null ? null : { dir: t.dir, ms: t.times[i], x: false };
}
/** ภาพตัวอย่างที่ถอดล่วงหน้าของวินาทีที่ fileSec (นับแบบ ffmpeg จากต้นไฟล์) · ยังไม่มี = null · ภาพท้ายสุดที่อาจเขียนไม่ครบไม่ใช้จนถอดครบ */
export function trickPeek(movie: string, fileSec: number): string | null {
  const k = trickPick(movie, fileSec);
  return k ? thumbUrl(k.dir + (k.x ? "\\x\\" : "\\") + k.ms + ".jpg") : null;
}
/** เวลาของไฟล์ (มิลลิวินาที) ของภาพตัวอย่างที่ trickPeek เลือกให้จุดนี้ · ยังไม่มีภาพคืน null
    กดบนเส้นเวลาแล้วไปเฟรมของภาพที่เห็นตอนชี้ ไม่ใช่เฟรมตรงเมาส์ ภาพตัวอย่างห่างจุดที่ชี้ได้ราว 1 วินาที ถ้ามีจุดตัดฉากคั่นจะได้คนละฉาก
    (BUGS ข้อ 186 "เอาเมาส์ไปจิ้มที่เเถบเวลา ได้รูปหัวเหลือง เเต่พอกดเเล้วเอาเมาส์ออกกลับได้อีกรูป") */
export function trickTime(movie: string, fileSec: number): number | null {
  return trickPick(movie, fileSec)?.ms ?? null;
}
/** ลำดับของเวลาใน ts (เรียงน้อยไปมาก) ที่ใกล้ ms ที่สุดทั้งก่อนและหลัง · ยังถอดไม่ครบและ ms เลยภาพท้ายสุดคืน null ภาพท้ายสุดของงานที่ยังวิ่งอาจเขียนไฟล์ไม่จบ ใช้ไม่ได้ */
export function nearestTime(ts: number[], ms: number, done: boolean): number | null {
  const n = done ? ts.length : ts.length - 1;
  if (n <= 0 || (!done && ms > ts[n - 1] + 1000)) return null;
  let lo = 0, hi = n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] <= ms) lo = m + 1; else hi = m; }
  return lo === 0 ? 0 : lo >= n || ms - ts[lo - 1] <= ts[lo] - ms ? lo - 1 : lo;
}
/** ความคืบหน้าของรอบถอดภาพตัวอย่างทั้งเรื่องรอบแรก (ภาพของคีย์เฟรม) · ms เวลาของไฟล์ที่ถอดถึงแล้ว · done ถอดครบ · ยังไม่เริ่มคืน null (BUGS ข้อ 203.64) */
export function trickProgress(movie: string): { ms: number; done: boolean } | null {
  const t = tricks.get(movie);
  if (!t) return null;
  return { ms: t.times.length ? t.times[t.times.length - 1] : 0, done: t.done };
}
// ช่องทางทดสอบ ระบบจำลองไม่มีรอบถอดภาพตัวอย่าง ตัวตรวจป้อนความคืบหน้าเอง (BUGS ข้อ 203.64) · ไม่มีภาพจริง ไม่ตั้ง dir ภาพตอนชี้จึงไม่ใช้
if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __trickSet: (movie: string, times: number[], done: boolean) => { tricks.set(movie, { movie, dir: "", times, done, exact: [], exactDone: false }); notifySoon(); } });
/** ปิดหนังแล้วลบภาพตัวอย่างของเรื่องนั้น · stillOpen อีกหน้า (ดูหนังหรือเฟรม) ยังเปิดเรื่องเดียวกันอยู่ ไม่ลบ (BUGS ข้อ 175.72) */
export function dropTrick(movie: string | null | undefined, stillOpen: boolean) {
  if (!movie || stillOpen || !tricks.has(movie)) return;
  tricks.delete(movie);
  void grabApi.trickDrop(movie).catch(() => {});
}
