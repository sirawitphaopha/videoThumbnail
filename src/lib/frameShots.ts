/* ภาพหนังตรงเฟรม ดึงทีละสี่เฟรม เก็บที่ดึงแล้วไว้ใช้ซ้ำ และดึงเฟรมถัดไปรอไว้ (BUGS ข้อ 109) (แบ่งไฟล์ BUGS ข้อ 1294) */
import { vidApi, type VidTable } from "./api";

/** เวลาที่สั่ง ffmpeg ไปหาเฟรม n · เวลาเฟรมในไฟล์ (ตัดเศษเป็น ms แล้ว) ลบครึ่ง ms ให้เฟรมก่อนหน้าถูกทิ้งแต่เฟรม n ไม่ถูกทิ้ง
    คิดแบบเดียวกับ seek_of ในเทสของ vidframes.rs */
export function seekOf(t: VidTable, n: number) {
  const i = Math.max(0, Math.min(t.times.length - 1, n));
  return Math.max(0, (t.times[i] + t.base) / 1000 - t.start - 0.0005);
}

/** ภาพที่ดึงแล้ว เก็บตามลำดับใช้ล่าสุด ไม่เกินราว 40 MB */
const imgs = new Map<string, string>();
let imgBytes = 0;
const LIMIT = 40 * 1024 * 1024;
const inflight = new Map<string, Promise<void>>();
const ikey = (movie: string, h: number, n: number) => `${movie}|${h}|${n}`;
function put(k: string, v: string) {
  const old = imgs.get(k);
  if (old) {
    imgBytes -= old.length;
    imgs.delete(k);
  }
  imgs.set(k, v);
  imgBytes += v.length;
  for (const [kk, vv] of imgs) {
    if (imgBytes <= LIMIT) break;
    imgs.delete(kk);
    imgBytes -= vv.length;
  }
}
export function cachedFrame(movie: string, h: number, n: number) {
  const k = ikey(movie, h, n),
    v = imgs.get(k);
  if (v) {
    imgs.delete(k);
    imgs.set(k, v);
  }
  return v ?? null;
}

/** ดึงภาพทีละชุด 4 เฟรมในการเปิดไฟล์ครั้งเดียว · ถอยหลังดึงชุดที่จบที่เฟรมนั้น เดินหน้าดึงชุดที่เริ่มที่เฟรมนั้น */
function fetchRun(movie: string, t: VidTable, n0: number, h: number): Promise<void> {
  const k = `${movie}|${h}|${n0}`;
  const had = inflight.get(k);
  if (had) return had;
  const p = vidApi
    .frames(movie, seekOf(t, n0), 4, h)
    .then((urls) => {
      urls.forEach((u, i) => put(ikey(movie, h, n0 + i), u));
    })
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

export async function frameImage(movie: string, t: VidTable, n: number, h: number, dir: 1 | -1 = 1): Promise<string> {
  const hit = cachedFrame(movie, h, n);
  if (hit) return hit;
  await fetchRun(movie, t, dir < 0 ? Math.max(0, n - 3) : n, h);
  const v = cachedFrame(movie, h, n);
  if (!v) throw new Error("ดึงภาพหนังไม่ได้");
  return v;
}

/** เก็บภาพถัดไปตามทิศที่เดินไว้ก่อน กดเดินต่อแล้วขึ้นทันที */
export function prefetch(movie: string, t: VidTable, n: number, h: number, dir: 1 | -1) {
  const next = n + dir;
  if (next < 0 || next >= t.times.length || cachedFrame(movie, h, next)) return;
  void fetchRun(movie, t, dir < 0 ? Math.max(0, next - 3) : next, h).catch(() => {});
}
