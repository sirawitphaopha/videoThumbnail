/* รายการภาพที่บันทึกของแต่ละเรื่อง จำไว้ข้ามการสลับหน้า สองคลังใช้ก้อนเดียวกัน (BUGS ข้อ 202.2 · 1113)
   อ่านทีละสามเรื่อง อ่านใหม่เฉพาะเรื่องที่จำนวนภาพบันทึกเปลี่ยน · อ่านไม่สำเร็จจดไว้ให้หน้าบอกบนจอ */
import { useEffect, useSyncExternalStore } from "react";
import { grabApi, type Movie, type SavedOut } from "../../lib/api";
import { itemsOf, type GalShot } from "./galleryCalc";

type Kept = { sig: number; list: SavedOut[]; err: boolean };
const kept = new Map<string, Kept>();
const LANES = 3;
/** ระหว่างอ่านหลายร้อยเรื่อง บอกหน้าจอไม่ถี่กว่านี้ */
const TELL_MS = 80;
const sigOf = (m: Movie) => m.framesSaved?.length ?? 0;

let version = 0,
  told = 0;
const subs = new Set<() => void>();
const tell = () => {
  version++;
  told = performance.now();
  subs.forEach((f) => f());
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

const stale = (m: Movie) => kept.get(m.path)?.sig !== sigOf(m);
/** เรื่องที่รออ่าน เฉพาะของหน้าที่เปิดอยู่ · busy กำลังอ่าน อีกคลังขอซ้ำไม่อ่านซ้ำ */
let queue: Movie[] = [];
const busy = new Set<string>();

async function read(m: Movie) {
  const sig = sigOf(m);
  busy.add(m.path);
  try {
    kept.set(m.path, { sig, list: await grabApi.saved(m.path, m.id), err: false });
  } catch {
    kept.set(m.path, { sig, list: [], err: true });
  }
  busy.delete(m.path);
  if ((!queue.length && !busy.size) || performance.now() - told > TELL_MS) tell();
  pump();
}
function pump() {
  while (busy.size < LANES) {
    const m = queue.shift();
    if (!m) return;
    if (stale(m) && !busy.has(m.path)) void read(m);
  }
}

/** อ่านเรื่องที่ยังไม่รู้หรือเปลี่ยนไปแล้ว ระหว่างที่หน้านี้เปิดอยู่ · คืนเลขที่เปลี่ยนเมื่อรายการเปลี่ยน */
export function useSavedShots(movies: Movie[], active: boolean): number {
  const now = useSyncExternalStore(sub, () => version);
  useEffect(() => {
    if (!active) return;
    queue = movies.filter(stale);
    pump();
    return () => {
      queue = [];
    };
  }, [movies, active, now]);
  return now;
}

export const shotsRead = (m: Movie) => kept.has(m.path);
/** รายการที่มียังไม่ถึงภาพล่าสุดของเรื่องนี้ กำลังรออ่าน */
export const shotsBehind = stale;
export const shotsFailed = (m: Movie) => !!kept.get(m.path)?.err;

const made = new WeakMap<Movie, { list: SavedOut[]; items: GalShot[] }>();
const UNREAD: SavedOut[] = [];
/** ภาพของเรื่องนี้ · เรื่องกับรายการไม่เปลี่ยนใช้ชิ้นเดิม · ยังไม่ได้อ่านรายการภาพ มีแค่หัวใจ */
export function shotsOf(m: Movie): GalShot[] {
  const list = kept.get(m.path)?.list ?? UNREAD;
  let k = made.get(m);
  if (!k || k.list !== list) made.set(m, (k = { list, items: itemsOf(m, list) }));
  return k.items;
}

/** อ่านรายการของเรื่องนี้ใหม่หลังบันทึก · รายการเดิมยังแสดงจนอ่านเสร็จ ไม่กลับไปโครงจาง */
export function rereadShots(m: Movie) {
  const k = kept.get(m.path);
  if (k) kept.set(m.path, { ...k, sig: -1 });
  tell();
}

/** ช่องทางทดสอบ ล้างที่จำไว้ (ตัวตรวจ check-gallery) */
if (import.meta.env.DEV)
  (window as unknown as { __galForget?: () => void }).__galForget = () => {
    kept.clear();
    tell();
  };
