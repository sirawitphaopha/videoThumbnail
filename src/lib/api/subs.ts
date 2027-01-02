/* คำสั่งของตัวดูซับ (frameApi subApi) กับชนิดข้อมูล · หน้าแก้ซับอยู่ subdoc.ts ภาพหนังกับเสียง video.ts ส่งออก PGS กับแปลงซับภาพ subpic.ts (แบ่งต่อ BUGS ข้อ 729.2)
   แยกจาก src/lib/api.ts ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 6.1) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน · ไฟล์อื่น import ผ่าน src/lib/api (index.ts ส่งต่อทุกชื่อ) */
import { call } from "./core";

/* ตัวดูซับ (แผนเสียงและซับ ขั้น 6 · subs.rs) · เวลาเป็นวินาทีตามไฟล์ ยังไม่บวกดีเลย์ */
export type Cue = { n: number; start: number; end: number; text: string };
export type SubText = { raw: string; kind: "srt" | "ass" | "vtt"; charset: string; cues: Cue[] };
export type SubImg = {
  n: number;
  start: number;
  end: number | null;
  w: number;
  h: number;
  canvas: [number, number];
  at: [number, number];
  png: string;
};
/** เวลากับตำแหน่งของซับรูปอย่างเดียว ไม่มีตัวภาพ (BUGS ข้อ 729.2 เดิมเขียนว่ามี png ทั้งที่ Rust ไม่ได้ส่ง) */
export type SubImgTime = Omit<SubImg, "png"> & { forced: boolean };
/** ภาพสุ่มจากหนัง แสดงแทนแถบทะแยงในเรื่องที่ยังไม่มีปก · null = ดึงไม่ได้ */
export const frameApi = {
  movie: (path: string, duration: number) => call<string | null>("movie_frame", { path, duration }),
};

/** ภาพซับรูปที่โหลดแล้ว จำไว้ตามไฟล์ แทร็ก หน้า · สลับดูซับกับ OCR ของไฟล์เดิมแล้วได้ภาพทันที ไม่ต้องรอฝั่ง Rust อ่านใหม่
   (BUGS ข้อ 263 พี่กันถาม "กดกลับไปมา ทำไมมันโหลดตลอดเลย ทั้งที่ไฟล์เดียวกัน") · เก็บล่าสุด 16 ชุด · วาดสีใหม่ของ VobSub ล้างของไฟล์นั้น · คำขอที่ล้มไม่จำ */
/* จำผลตามขนาดจริงแทนจำนวนชุด (BUGS ข้อ 346.1 ⑪) · เดิมเก็บ 16 ชุด หน้า OCR ขอทีละ 40 ภาพ ซับพันภาพมี 25 ชุด
   ชุดแรก ๆ ถูกทิ้งก่อนสลับกลับมา ต้องให้ฝั่ง Rust อ่านใหม่ · ตอนนี้เก็บได้ถึงราว 96 MB ของข้อความภาพ (ภาพซับบรรทัดหนึ่งราว 5 ถึง 30 KB)
   ผลที่ได้แล้วอ่านได้ทันทีด้วย peekSub ตัวดูซับรูปตั้งค่าเริ่มจากผลนี้ ไม่ขึ้นโครงจางก่อน (ข้อ 346.1 ①) */
type MemoEnt = { p: Promise<unknown>; v?: unknown; size: number };
const imgMemo = new Map<string, MemoEnt>();
const MEMO_MAX_BYTES = 96 * 1024 * 1024,
  MEMO_MAX_SETS = 400;
let memoBytes = 0;
/** ขนาดคร่าว ๆ ของผล นับความยาวข้อความภาพ (data URL) · รายการเวลาไม่มีภาพ นับตามจำนวนรายการ */
function memoSize(v: unknown): number {
  const items = Array.isArray(v) ? v : (v as { items?: unknown[] } | null)?.items;
  if (!Array.isArray(items)) return 64;
  return items.reduce<number>((a, it) => a + 96 + ((it as { png?: string }).png?.length ?? 0), 64);
}
function memoDrop(key: string) {
  const e = imgMemo.get(key);
  if (!e) return;
  memoBytes -= e.size;
  imgMemo.delete(key);
}
function memoTrim() {
  while ((memoBytes > MEMO_MAX_BYTES || imgMemo.size > MEMO_MAX_SETS) && imgMemo.size > 1) {
    const old = imgMemo.keys().next().value;
    if (old === undefined) break;
    memoDrop(old);
  }
}
function memo<T>(key: string, run: () => Promise<T>): Promise<T> {
  const hit = imgMemo.get(key);
  if (hit) {
    imgMemo.delete(key);
    imgMemo.set(key, hit);
    return hit.p as Promise<T>;
  }
  const p = run();
  const ent: MemoEnt = { p, size: 0 };
  imgMemo.set(key, ent);
  p.then(
    (v) => {
      if (imgMemo.get(key) !== ent) return;
      ent.v = v;
      ent.size = memoSize(v);
      memoBytes += ent.size;
      memoTrim();
    },
    () => {
      if (imgMemo.get(key) === ent) imgMemo.delete(key);
    },
  );
  return p;
}
/** ผลที่ได้แล้วของคำขอนี้ ยังไม่ได้หรือไม่เคยขอคืน undefined · ไม่นับเป็นการใช้ล่าสุด */
function peekSub<T>(key: string): T | undefined {
  return imgMemo.get(key)?.v as T | undefined;
}
/** ล้างภาพที่จำไว้ของไฟล์และแทร็กนี้ (ภาพถูกวาดใหม่) */
export function forgetSubImages(path: string, ff: number) {
  for (const k of imgMemo.keys()) if (k.startsWith(`${path}|${ff}|`)) memoDrop(k);
}
// ทางลัดให้ตัวตรวจ เฉพาะรุ่นทดสอบ · จำนวนชุดกับขนาดที่จำอยู่
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __subMemo: () => ({ sets: imgMemo.size, bytes: memoBytes }),
  });

/* ซับตัวหนังสือที่อ่านแล้ว จำตามไฟล์ แทร็ก ขนาด เวลาแก้ไฟล์ (BUGS ข้อ 359.3 รายงานข้อ 346.3 ข้อ 3)
   เดิมเปิดตัวดูซับซ้ำหรือสลับแทร็กไปกลับ ฝั่ง Rust ดึงแทร็กออกจากหนังแล้วอ่านใหม่ทุกครั้ง หนังใหญ่หลายวินาทีถึงนาที
   ตอนนี้เช็กขนาดกับเวลาแก้ไฟล์ก่อน (subdoc_stamp ไม่อ่านไฟล์) ตรงกับที่จำไว้ใช้ผลเดิม ไฟล์ถูกแก้หรือบันทึกทับอ่านใหม่
   เช็กไม่ได้ (ไฟล์หาย หรือคำสั่งล้ม) ไม่ใช้ที่จำ · จำ 24 ชุดหรือราว 64 MB ทิ้งชุดที่ใช้นานสุดก่อน */
type TextEnt = { stamp: string; p: Promise<SubText>; v?: SubText; size: number };
const textMemo = new Map<string, TextEnt>();
const TEXT_MAX_SETS = 24,
  TEXT_MAX_BYTES = 64 * 1024 * 1024;
let textBytes = 0;
const textKey = (path: string, inMovie: boolean, tid: number, ff: number) => `${path}|${inMovie ? 1 : 0}|${tid}|${ff}`;
function textDrop(k: string) {
  const e = textMemo.get(k);
  if (!e) return;
  textBytes -= e.size;
  textMemo.delete(k);
}
async function textOf(path: string, inMovie: boolean, tid: number, ff: number): Promise<SubText> {
  const key = textKey(path, inMovie, tid, ff);
  let stamp = "";
  try {
    const [s, m] = await call<[number, number]>("subdoc_stamp", { path });
    if (s || m) stamp = `${s}|${m}`;
  } catch {
    /* เช็กไม่ได้ อ่านใหม่ */
  }
  const hit = textMemo.get(key);
  if (stamp && hit && hit.stamp === stamp) {
    textMemo.delete(key);
    textMemo.set(key, hit);
    return hit.p;
  }
  textDrop(key);
  const p = call<SubText>("sub_text", { path, inMovie, tid, ff });
  if (!stamp) return p;
  const ent: TextEnt = { stamp, p, size: 0 };
  textMemo.set(key, ent);
  p.then(
    (v) => {
      if (textMemo.get(key) !== ent) return;
      ent.v = v;
      ent.size = v.raw.length * 2 + v.cues.reduce((a, c) => a + 48 + c.text.length * 2, 0);
      textBytes += ent.size;
      while ((textBytes > TEXT_MAX_BYTES || textMemo.size > TEXT_MAX_SETS) && textMemo.size > 1) {
        const o = textMemo.keys().next().value;
        if (o === undefined) break;
        textDrop(o);
      }
    },
    () => {
      if (textMemo.get(key) === ent) textMemo.delete(key);
    },
  );
  return p;
}
/** ล้างซับตัวหนังสือที่จำไว้ของไฟล์นี้ (หน้าแก้ซับบันทึกทับ) · ไม่ล้างก็ปลอดภัย เพราะเช็กเวลาแก้ไฟล์ทุกครั้ง แต่เวลาแก้ไฟล์ของ Windows ละเอียดไม่ถึงทุกกรณี */
export function forgetSubText(path: string) {
  for (const k of textMemo.keys()) if (k.startsWith(`${path}|`)) textDrop(k);
}
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __subTextMemo: () => ({ sets: textMemo.size, bytes: textBytes }),
  });

export const subApi = {
  text: textOf,
  /** ซับตัวหนังสือที่จำไว้ อ่านทันทีไม่รอ ยังไม่ได้เช็กเวลาแก้ไฟล์ ใช้วาดก่อนแล้วให้ text เช็กตาม (BUGS ข้อ 359.3) */
  peekText: (path: string, inMovie: boolean, tid: number, ff: number) =>
    textMemo.get(textKey(path, inMovie, tid, ff))?.v,
  frame: (movie: string, t: number, h?: number) => call<string>("sub_frame", { movie, t, h: h ?? null }),
  wave: (movie: string, stream: number, t0: number, t1: number, cols: number) =>
    call<number[]>("sub_wave", { movie, stream, t0, t1, cols }),
  images: (path: string, ff: number, page: number, per: number) =>
    memo(`${path}|${ff}|img|${page}|${per}`, () =>
      call<{ total: number; items: SubImg[]; broken: number; cut: boolean }>("sub_images", { path, ff, page, per }),
    ),
  imageTimes: (path: string, ff: number) =>
    memo(`${path}|${ff}|times`, () => call<SubImgTime[]>("sub_image_times", { path, ff })),
  /** ผลของ images กับ imageTimes ที่ได้แล้ว อ่านทันทีไม่รอ (BUGS ข้อ 346.1) · ยังไม่มีคืน undefined */
  peekImages: (path: string, ff: number, page: number, per: number) =>
    peekSub<{ total: number; items: SubImg[]; broken: number; cut: boolean }>(`${path}|${ff}|img|${page}|${per}`),
  peekImageTimes: (path: string, ff: number) => peekSub<SubImgTime[]>(`${path}|${ff}|times`),
  /** ยกเลิกการเปิดซับรูปที่ค้างอยู่ คำสั่งที่รอตอบว่า IMG_CANCELLED (BUGS ข้อ 162.8) · หยุดเฉพาะไฟล์กับแทร็กนี้ ไม่กระทบหน้าอื่น (AUDIT-2026-12-12 ข้อ 22) */
  cancelImages: (path: string, ff: number) => call<void>("sub_images_cancel", { path, ff }),
};
/** ข้อความที่ฝั่ง Rust ตอบตอนยกเลิกการเปิดซับรูป (IMG_CANCELLED ใน subtitle/vobsub.rs) */
export const IMG_CANCELLED = "ยกเลิกการเปิดซับรูปแล้ว";
export const isImgCancelled = (e: unknown) => String(e).includes(IMG_CANCELLED);
