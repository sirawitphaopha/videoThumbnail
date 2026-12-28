/* ค่าของภาพเคลื่อนไหว GIF WebP AVIF ค่าตั้งต้น เพดาน จำนวนเฟรม ความยาว และช่องที่ใช้ไม่ได้ (BUGS ข้อ 1113 · แผน encode ชั้น 2.3)
   ฟังก์ชันล้วน ไม่แตะหน้าจอ · เพดานมาจาก animLimits.json ชุดเดียวกับ Rust
   ค่ามีสองกลุ่ม ค่าของภาพ (ช่วง ความเร็ว ตัดขอบ สี) ทุกชนิดใช้ร่วมกัน · ค่าของไฟล์ (ขนาด คุณภาพ) แต่ละชนิดจำของตัวเอง */
import type { AnimKind, AnimSpec } from "../api/anim";
import { FILTERS_OFF, filtersOf } from "../encode/filtersOff";
import { layoutOf, type Shape } from "../encode/picture";
import LIMITS from "./animLimits.json";

export const KINDS: AnimKind[] = ["gif", "webp", "avif"];
export const KIND_NAME: Record<AnimKind, string> = { gif: "GIF", webp: "WebP", avif: "AVIF" };
/** ใช้เวลาทำนานขึ้น กี่ขั้น · gif คือ --fast ปกติ --extra ของ gifski · webp คือ compression_level · avif คือ 13 ลบ preset ของ SVT-AV1 */
export const EFFORT: Record<AnimKind, { most: number; usual: number }> = {
  gif: { most: 2, usual: 1 },
  webp: { most: 6, usual: 4 },
  avif: { most: 13, usual: 7 },
};

const FILE_KEYS = [
  "width",
  "fps",
  "loop",
  "quality",
  "colors",
  "dither",
  "motion",
  "lossy",
  "lossless",
  "bits",
  "effort",
  "maxKb",
] as const;
export type AnimFile = Pick<AnimSpec, (typeof FILE_KEYS)[number]>;
export type AnimLook = Omit<AnimSpec, keyof AnimFile | "kind">;
export type AnimFiles = Record<AnimKind, AnimFile>;
export type AnimField = keyof AnimSpec;

const FILE: AnimFile = {
  width: LIMITS.width.usual,
  fps: { mode: "same", value: 0 },
  loop: 0,
  quality: 80,
  colors: LIMITS.kinds.gif.colors,
  dither: "",
  motion: 100,
  lossy: 100,
  lossless: false,
  bits: 8,
  effort: 0,
  maxKb: 0,
};
export const firstFiles = (): AnimFiles => ({
  gif: { ...FILE, fps: { mode: "half", value: 0 }, quality: 90, effort: EFFORT.gif.usual },
  webp: { ...FILE, effort: EFFORT.webp.usual },
  avif: { ...FILE, quality: 65, bits: 10, effort: EFFORT.avif.usual },
});
export const firstLook = (from: number, to: number): AnimLook => ({
  from,
  to,
  speed: 1,
  play: "forward",
  picture: { short: 0, aspect: "", aspectFit: "", filters: FILTERS_OFF },
  crop: null,
  burn: null,
});

/** แยกค่าที่แก้ออกเป็นของไฟล์กับของภาพ */
export function parted(patch: Partial<AnimSpec>): { file: Partial<AnimFile>; look: Partial<AnimLook> } {
  const isFile = (k: string) => (FILE_KEYS as readonly string[]).includes(k),
    pick = (want: boolean) => Object.fromEntries(Object.entries(patch).filter(([k]) => isFile(k) === want));
  return { file: pick(true), look: pick(false) };
}

/* ---------- หนังต้นทาง ---------- */
/** เรื่องที่ต้องรู้ของหนัง */
export type Film = { fps: number; shape: Shape };

/** ขนาดภาพก่อนย่อ หลังตัดขอบ หมุน และจัดสัดส่วน · จุดภาพที่ไม่เป็นจัตุรัสยืดความกว้างให้แล้ว */
export function naturalOf(spec: Pick<AnimSpec, "kind" | "picture" | "crop">, film: Film): { w: number; h: number } {
  const { w, h, sar } = layoutOf({ ...spec.picture, short: 0 }, film.shape, chromaOf(spec.kind), spec.crop).out;
  return { w: Math.max(1, Math.round(w * sar)), h: Math.max(1, h) };
}
/** GIF เก็บสีทุกจุด WebP กับ AVIF เก็บสีครึ่งความละเอียด ด้านจึงเป็นเลขคู่ */
export const chromaOf = (kind: AnimKind) => (kind === "gif" ? "444" : "420");

export type WidthCap = { most: number; by: "film" | "side" };
/** กว้างได้แค่ไหน ชนต้นฉบับหรือชนเพดานของนามสกุล ภาพแนวตั้งชนที่ความสูงก่อน */
export function widthCap(spec: Pick<AnimSpec, "kind" | "picture" | "crop">, film: Film): WidthCap {
  const { w, h } = naturalOf(spec, film),
    side = Math.floor(LIMITS.kinds[spec.kind].side * Math.min(1, w / h));
  return !filtersOf(spec.picture).enlarge && w <= side ? { most: w, by: "film" } : { most: side, by: "side" };
}
export const heightOf = (spec: AnimSpec, film: Film): number => {
  const { w, h } = naturalOf(spec, film);
  return Math.max(1, Math.round((spec.width * h) / w));
};

/* ---------- เฟรมเรต ---------- */
export const fpsCap = (kind: AnimKind): number => LIMITS.kinds[kind].fps;
const round3 = (v: number) => +v.toFixed(3);
/** เฟรมเรตของหนังหารด้วยเลขน้อยสุดที่ไม่เกินเพดาน เว้นเฟรมเท่ากันภาพจึงไม่กระตุก */
export const evenRate = (kind: AnimKind, fps: number) => round3(fps / Math.ceil(fps / fpsCap(kind) - 1e-6));
/** เฟรมเรตของแบบนี้ก่อนดูเพดาน */
export const wantedRate = (fps: AnimSpec["fps"], film: number) =>
  fps.mode === "own" ? fps.value : fps.mode === "half" ? film / 2 : film;
export const rateOf = (spec: Pick<AnimSpec, "kind" | "fps">, film: number) =>
  Math.min(fpsCap(spec.kind), wantedRate(spec.fps, film));
/** เทียบกับหนัง even เว้นเฟรมเท่ากันทุกครั้ง · uneven เว้นไม่เท่ากัน เช่น 24 เหลือ 10 ต้องเว้น 2 บ้าง 3 บ้าง · repeat เกินหนัง ที่เกินเป็นเฟรมซ้ำ */
export function rhythmOf(rate: number, film: number): "even" | "uneven" | "repeat" {
  const each = film / rate;
  if (each < 0.999) return "repeat";
  return Math.abs(each - Math.round(each)) < 0.01 ? "even" : "uneven";
}

/** ค่าที่ส่งไปทำจริง ค่าที่จำไว้เกินที่หนังเรื่องนี้หรือชนิดนี้ทำได้ก็ลดให้อยู่ในเพดาน ค่าที่จำไว้ไม่เปลี่ยน */
export function fitted(spec: AnimSpec, film: Film | null): AnimSpec {
  if (!film) return spec;
  const { most } = widthCap(spec, film),
    fps =
      wantedRate(spec.fps, film.fps) > fpsCap(spec.kind)
        ? { mode: "own" as const, value: spec.fps.mode === "own" ? fpsCap(spec.kind) : evenRate(spec.kind, film.fps) }
        : spec.fps;
  return { ...spec, fps, width: Math.min(spec.width, most) };
}

/* ---------- จำนวนเฟรมกับความยาว ---------- */
/** ไปแล้วกลับ เฟรมสองปลายไม่ซ้ำ */
export function framesOf(spec: AnimSpec, film: number): number {
  const once = Math.max(1, Math.round(((spec.to - spec.from) / spec.speed) * rateOf(spec, film)));
  return spec.play === "bounce" ? Math.max(1, once * 2 - 2) : once;
}
export const secondsOf = (spec: AnimSpec, film: number) => framesOf(spec, film) / rateOf(spec, film);

/** ความยาวที่ได้จากช่วงนี้ คิดความเร็วกับไปกลับแล้ว ยังไม่ปัดเป็นเฟรม */
const played = ({ from, to, speed, play }: AnimSpec) => ((to - from) / speed) * (play === "bounce" ? 2 : 1);
/** เลือกช่วงของหนังได้ยาวสุดกี่วินาที เพดานนับที่ไฟล์ซึ่งโปรแกรมดูภาพกางทุกเฟรมไว้ในแรม */
export const rangeCap = ({ speed, play }: Pick<AnimSpec, "speed" | "play">) =>
  (LIMITS.seconds.most * speed) / (play === "bounce" ? 2 : 1);
/** ยาวเกินเพดานไหม ไม่เกินคืน null · เผื่อเศษของเวลาเฟรม */
export function tooLong(spec: AnimSpec): string | null {
  const s = played(spec);
  return s <= LIMITS.seconds.most + 0.05
    ? null
    : `ภาพเคลื่อนไหวยาวได้ไม่เกิน ${LIMITS.seconds.most} วินาที ช่วงนี้ทำแล้วยาว ${s.toFixed(1)} วินาที`;
}

/* ---------- ช่องที่ใช้ไม่ได้ ---------- */
/** gifski เลือกสีกับไล่สีเองทั้งหมด กำหนดเองเมื่อไหร่ต้องใช้ palettegen กับ paletteuse ของ ffmpeg */
export const byPalette = (s: AnimSpec) => s.kind === "gif" && (s.colors < LIMITS.kinds.gif.colors || s.dither !== "");

/** เหตุผลของช่องที่ชนิดนี้หรือค่าชุดนี้ไม่ใช้ */
export function offOf(s: AnimSpec): Partial<Record<AnimField, string>> {
  const name = KIND_NAME[s.kind],
    off: Partial<Record<AnimField, string>> = {};
  if (s.kind !== "gif") {
    off.colors = off.dither = `${name} ไม่จำกัดจำนวนสี จึงไม่ต้องไล่สี`;
    off.motion = off.lossy = `เป็นค่าของ gifski ซึ่งใช้ทำ GIF เท่านั้น`;
  } else if (byPalette(s))
    off.quality =
      off.effort =
      off.motion =
      off.lossy =
        "กำหนดจำนวนสีหรือวิธีไล่สีเอง โปรแกรมทำด้วย ffmpeg แทน gifski ช่องนี้จึงไม่มีผล";
  if (s.kind !== "webp") off.lossless = `${name} ไม่มีแบบไม่เสียคุณภาพในโปรแกรมนี้`;
  else if (s.lossless) off.quality = "แบบไม่เสียคุณภาพเก็บภาพครบทุกจุด จึงไม่มีระดับคุณภาพ";
  if (s.kind !== "avif") off.bits = `${name} เก็บสีได้ 8 บิตเท่านั้น`;
  return off;
}

/* ---------- จำค่าล่าสุดต่อชนิด ---------- */
const KEY = "ms.anim";
/** จำเฉพาะค่าของไฟล์ ขอบกับสีเป็นของฉากนั้น เอาไปใช้กับฉากอื่นแล้วได้ภาพผิด */
export function loadAnim(): { kind: AnimKind; files: AnimFiles } {
  const files = firstFiles();
  try {
    const was = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      kind?: AnimKind;
      files?: Partial<AnimFiles>;
    } | null;
    if (!was) return { kind: "gif", files };
    for (const k of KINDS) files[k] = { ...files[k], ...was.files?.[k] };
    return { kind: KINDS.find((k) => k === was.kind) ?? "gif", files };
  } catch {
    return { kind: "gif", files };
  }
}
export function saveAnim(kind: AnimKind, files: AnimFiles) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ kind, files }));
  } catch {
    /* จำไม่ได้ก็ใช้ค่านี้ไปก่อนจนปิดโปรแกรม */
  }
}

/* ---------- ชื่อไฟล์ ---------- */
/** ตัดให้ไม่เกิน max ตรงช่องว่างถ้าไม่ต้องทิ้งเกินครึ่ง · ไม่ผ่ากลางตัวอักษรที่กินสองหน่วย */
function cutAtWord(text: string, max: number): string {
  const part = text.slice(0, max).replace(/[\uD800-\uDBFF]$/, ""),
    gap = text[max] === " " ? part.length : part.lastIndexOf(" ");
  return gap > max / 2 ? part.slice(0, gap) : part;
}
/** เครื่องหมายที่ Windows ไม่ให้ใช้ในชื่อไฟล์ และจุดกับช่องว่างท้ายชื่อ */
export const safeName = (name: string) =>
  name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/, "")
    .trim();
/** ที่อยู่ไฟล์ยาวได้เท่านี้ ตรงกับ MAX_PATH_LEN ใน src-tauri/src/cover/rename.rs · เผื่อนามสกุลไฟล์ที่ยังทำไม่เสร็จกับเลขต่อท้ายตอนชื่อซ้ำ */
const PATH_MAX = 259,
  TAIL_ROOM = 20,
  TITLE_MIN = 12;
/** ชื่อหนังตามด้วยเวลาแบบเดียวกับภาพเฟรม แล้วชื่อฉาก · ชื่อหนังยาวจนที่อยู่ไฟล์ใน dir เกินที่ Windows รับได้ ย่อเฉพาะชื่อหนัง (BUGS ข้อ 1375) */
export function firstName(title: string, seconds: number, scene: string, dir = ""): string {
  const s = Math.floor(seconds),
    two = (n: number) => String(n).padStart(2, "0");
  const tail = safeName(`${two(Math.floor(s / 3600))}-${two(Math.floor(s / 60) % 60)}-${two(s % 60)} ${scene}`),
    room = Math.max(TITLE_MIN, PATH_MAX - TAIL_ROOM - dir.length - tail.length - 2),
    whole = safeName(title);
  return safeName(`${whole.length > room ? cutAtWord(whole, room) : whole} ${tail}`);
}
