/* ภาพย่อของหน้าคลังภาพ ถอดเฉพาะภาพที่เลื่อนมาเห็น ทีละสองภาพ (BUGS ข้อ 202.2)
   ภาพนิ่งถอดจากไฟล์หนังสูง 216 จุด ไม่โหลดไฟล์ภาพที่บันทึกขนาดเต็มมาวางในตาราง กันแรมพุ่งตอนมีภาพหลายร้อยภาพ (BUGS ข้อ 196)
   ภาพที่บันทึกโดยไม่ได้กดหัวใจรู้แค่เลขเฟรม ต้องอ่านตารางเวลาของหนังก่อน (อ่านครั้งเดียวต่อเรื่อง ฝั่งโปรแกรมเก็บไว้ในเครื่อง)
   ไฟล์หนังหาย (ไดรฟ์ถอด) หรือถอดไม่ได้ ใช้ไฟล์ภาพที่บันทึกแทน ไม่มีทั้งสองอย่างบอกว่าดึงภาพไม่ได้
   ภาพเคลื่อนไหวใช้เฟรมแรกของไฟล์ อาจตัดขอบหรือเล่นย้อน ไม่ตรงกับภาพในหนัง · ฉากมีหน้าปกของตัวเองแล้ว ไม่ต้องถอด (BUGS ข้อ 1113) */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { thumbUrl, vidApi, type VidTable } from "../../lib/api";
import { faceAt } from "../../lib/poses/asScene";
import { seekOf } from "../../lib/vidFrames";
import type { GalItem, GalShot } from "./galleryCalc";
import { canvasOf, loadPicture } from "./pictures";

const H = 216;
const LIMIT = 400;
const LANES = 2;
const got = new Map<string, string>();
const bad = new Set<string>();
const queue: GalItem[] = [];
const queued = new Set<string>();
let running = 0;
const BAD = "!bad";
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());
const tables = new Map<string, Promise<VidTable>>();
/** ตารางเวลาของหนัง */
export function tableOf(movie: string): Promise<VidTable> {
  let p = tables.get(movie);
  if (!p) {
    p = vidApi.table(movie);
    p.catch(() => tables.delete(movie));
    tables.set(movie, p);
  }
  return p;
}

/** ไฟล์ที่บันทึกที่เบราว์เซอร์เปิดได้ (HEIC กับ TIFF เปิดไม่ได้) */
export const viewable = (it: GalShot) => !!it.saved?.exists && !/\.(heic|heif|tif|tiff)$/i.test(it.saved.path);
export const fileUrl = (it: GalShot) => (viewable(it) ? thumbUrl(it.saved!.path) : null);
/** เวลาที่สั่ง ffmpeg ไปหาเฟรม · ใช้สูตรเดียวกับ seekOf เสมอ (บวกจุดเริ่มของภาพ base ลบจุดเริ่มของไฟล์ start)
    เดิมมีเวลาที่จดไว้แล้วใช้ตรง ๆ ไม่บวกจุดเริ่ม ไฟล์ที่ภาพไม่ได้เริ่มที่ต้นไฟล์ (H.264 มีเฟรม B ไฟล์ TS) ได้ภาพคลาดราว 2 เฟรม
    แต่ชื่อไฟล์บอกเลขเฟรมเดิม (AUDIT-2026-12-12 ข้อ 6 · BUGS ข้อ 436.6) · ตารางเฟรมมีแคชลงดิสก์ หนังที่กดหัวใจเคยเปิดหน้าเฟรมมาแล้ว
    เปิดตารางไม่ได้จริง ๆ ค่อยใช้เวลาที่จดไว้แบบเดิม */
export async function ssOf(it: GalShot): Promise<number> {
  try {
    const t = await tableOf(it.m.path);
    if (it.n >= 0 && it.n < t.times.length) return seekOf(t, it.n);
    if (it.ms >= 0) return Math.max(0, (it.ms + t.base) / 1000 - t.start - 0.0005);
    return seekOf(t, it.n);
  } catch (e) {
    if (it.ms >= 0) return Math.max(0, it.ms / 1000 - 0.0005);
    throw e;
  }
}

async function fromMovie(it: GalShot): Promise<string> {
  if (it.m.missing) throw new Error("missing");
  const [u] = await vidApi.frames(it.m.path, await ssOf(it), 1, H);
  if (!u) throw new Error("empty");
  return u;
}
async function firstFrame(url: string): Promise<string> {
  return canvasOf(await loadPicture(url), H).toDataURL("image/jpeg", 0.85);
}

/** ช่วงท่ากับหมุดไม่มีหน้าปกเก็บไว้ ถอดจากหนังเมื่อเห็นบนจอ (BUGS ข้อ 1232) */
async function fromSpan(path: string, at: number): Promise<string> {
  const [u] = await vidApi.frames(path, Math.max(0, at - 0.0005), 1, H);
  if (!u) throw new Error("empty");
  return u;
}
/** ฉากที่ต้องถอดหน้าปกเอง */
const bare = (it: GalItem) => it.kind !== "scene" || faceAt(it.scene) !== null;

async function work(it: GalItem): Promise<void> {
  if (it.kind === "scene") {
    const at = faceAt(it.scene),
      u = at === null || !it.scene.here ? null : await fromSpan(it.scene.file.path, at).catch(() => null);
    return u ? keep(it.key, u) : void bad.add(it.key);
  }
  const file = fileUrl(it),
    ways =
      it.kind === "anim"
        ? [() => (file ? firstFrame(file) : fromMovie(it)), () => fromMovie(it)]
        : [() => fromMovie(it), async () => file];
  for (const way of ways) {
    const u = await way().catch(() => null);
    if (u) return keep(it.key, u);
  }
  bad.add(it.key);
}
function keep(key: string, url: string) {
  got.set(key, url);
  for (const k of got.keys()) {
    if (got.size <= LIMIT) break;
    got.delete(k);
  }
}
function pump() {
  while (running < LANES && queue.length) {
    const it = queue.shift()!;
    queued.delete(it.key);
    if (got.has(it.key) || bad.has(it.key)) continue;
    running++;
    void work(it).finally(() => {
      running--;
      ping();
      pump();
    });
  }
}
function want(it: GalItem) {
  if (got.has(it.key) || bad.has(it.key) || queued.has(it.key)) return;
  queued.add(it.key);
  queue.push(it);
  pump();
}
function unwant(key: string) {
  if (!queued.delete(key)) return;
  const i = queue.findIndex((x) => x.key === key);
  if (i >= 0) queue.splice(i, 1);
}

const coverOf = (it: GalItem) => (it.kind === "scene" ? thumbUrl(it.scene.cover?.path ?? null) : null);
/** หน้าปกของฉากที่ไฟล์หายไปแล้ว */
const lost = new Set<string>();

/** ภาพย่อของชิ้นนี้ · ref ผูกกับกล่องภาพ เห็นบนจอแล้วค่อยถอด เลื่อนพ้นก่อนถึงคิวก็เอาออกจากคิว · onError ใส่ที่แท็กภาพ */
export function useThumb(it: GalItem) {
  // สมัครรับเฉพาะภาพของช่องนี้ ภาพอื่นถอดเสร็จช่องนี้ไม่วาดใหม่
  const snap = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => {
      if (bare(it)) return got.get(it.key) ?? (bad.has(it.key) ? BAD : "");
      const cover = coverOf(it);
      return cover && lost.has(cover) ? BAD : (cover ?? "");
    },
  );
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !bare(it) || got.has(it.key) || bad.has(it.key)) return;
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (e.isIntersecting) want(it);
          else unwant(it.key);
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      unwant(it.key);
    };
  }, [it.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const onError = () => {
    const cover = coverOf(it);
    if (!cover) return;
    lost.add(cover);
    ping();
  };
  return { ref, src: snap && snap !== BAD ? snap : null, failed: snap === BAD, onError };
}

/** ช่องทางทดสอบ ล้างภาพที่จำไว้ (ตัวตรวจ check-gallery) */
if (import.meta.env.DEV)
  (window as unknown as { __galThumbForget?: () => void }).__galThumbForget = () => {
    got.clear();
    bad.clear();
    lost.clear();
    tables.clear();
    ping();
  };

/** ภาพย่อที่มีแล้วของชิ้นนี้ ใช้ขึ้นก่อนตอนเปิดดูเต็มจอระหว่างรอภาพเต็ม */
export const thumbOf = (it: GalItem) => coverOf(it) ?? got.get(it.key) ?? null;
