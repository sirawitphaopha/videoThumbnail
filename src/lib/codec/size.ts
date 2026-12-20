/* ขนาดไฟล์หลังแปลงเสียง ราวเท่าไหร่ตามค่าในการ์ด (แบ่งจาก lib/codecAdv.ts) */
import { type Codec } from "../codecs";
import { type SizeCtx, type Vals, num } from "./core";

/* ---------- ขนาด ---------- */
export const kbpsSize = (k: number, x: SizeCtx) => x.secs * k * 125;
export const raw = (x: SizeCtx) => x.secs * x.rate * x.ch * (x.bits / 8);
/** AAC TVBR สเตอริโอ ราว kbps ต่อระดับ (มอคอัป AAC_Q) · หลายช่องคูณตามช่อง 5.1 ราว 1.87 เท่า */
export const AAC_Q: Record<number, number> = {
  0: 40,
  9: 45,
  18: 55,
  27: 65,
  36: 75,
  45: 90,
  54: 100,
  63: 115,
  73: 130,
  82: 165,
  91: 190,
  100: 225,
  109: 250,
  118: 285,
  127: 320,
};
export const aacCh = (ch: number) => (ch <= 2 ? ch / 2 : (1.87 * ch) / 6);
export const aacTvbrKbps = (q: number, ch: number) => {
  const k = Object.keys(AAC_Q)
    .map(Number)
    .reduce((b, s) => (Math.abs(s - q) < Math.abs(b - q) ? s : b), 91);
  return Math.round(AAC_Q[k] * aacCh(ch));
};
/** fdkaac VBR 1–5 ราว kbps ต่อช่อง */
export const FDK_VBR = [0, 28, 36, 52, 68, 104];
/** LAME V0–V9 ราว kbps สเตอริโอ (มอคอัป MP3_V) */
export const MP3_V = [245, 225, 190, 175, 165, 130, 115, 100, 85, 65];
/** FLAC Level 0–8 เปอร์เซ็นต์ของเสียงดิบ (มอคอัป FLAC_P) */
export const FLAC_P = [60, 58.5, 58, 56.5, 55.5, 55, 54.8, 54, 53];
export const WV_P: Record<string, number> = { Fast: 58, Normal: 55, High: 54, "Very High": 53 };
export const wvSize = (v: Vals, x: SizeCtx) =>
  ((raw(x) * (WV_P[String(v.mode)] ?? 55)) / 100) * (1 - 0.004 * num(v.extra, 0));
/** ALAC เปอร์เซ็นต์ของเสียงดิบ (ราว FLAC ระดับ 2–3) · โหมดเร็วใหญ่ขึ้นราว 24% (ลองจริง 10 พ.ย. 2569 refalac 3.07 เพลงทดสอบ 4.9 เป็น 6.1 MB) */
export const alacSize = (v: Vals, x: SizeCtx) => (raw(x) * (v.speed === "Fast" ? 69 : 56)) / 100;
/** Monkey's Audio กับ TAK เปอร์เซ็นต์ของเสียงดิบ (ค่าประมาณจากผลเทียบของผู้ทำ · ของจริงขึ้นกับเพลง) */
export const APE_P: Record<string, number> = { Fast: 57, Normal: 54, High: 53, "Extra High": 52, Insane: 51.5 };
export const apeSize = (v: Vals, x: SizeCtx) => (raw(x) * (APE_P[String(v.level)] ?? 54)) / 100;
export const takSize = (v: Vals, x: SizeCtx) =>
  ((raw(x) * (56 - num(v.preset, 2))) / 100) * (v.eval === "Max" ? 0.99 : v.eval === "Extra" ? 0.995 : 1);

/** บิตเรตเฉลี่ยที่คาดของ AAC ตามตัวแปลงกับโหมด (ใช้แสดงในการ์ดด้วย) */
export function aacKbps(v: Vals, eng: string, ch: number): number {
  if (eng === "qaac" && (v.mode ?? "TVBR") === "TVBR") return aacTvbrKbps(num(v.tvbr, 91), ch);
  if (eng === "fdkaac" && (v.mode ?? "VBR") === "VBR") return FDK_VBR[Math.min(5, Math.max(1, num(v.vbr, 5)))] * ch;
  return num(v.bitrate, 256);
}
export const mp3Kbps = (v: Vals) =>
  (v.mode ?? "VBR") === "VBR"
    ? MP3_V[Math.min(9, Math.max(0, num(v.vbrq, 2)))] * (v.stereo === "Mono" ? 0.6 : 1)
    : num(v.bitrate, 192);

/** ขนาดทั้งแทร็กตามค่าในการ์ด เป็นไบต์ */
export function advSize(c: Codec["id"], eng: string, v: Vals, x: SizeCtx): number {
  switch (c) {
    case "opus":
    case "ac3":
      return kbpsSize(num(v.bitrate, 256), x);
    case "aac":
      return kbpsSize(aacKbps(v, eng, x.ch), x);
    case "mp3":
      return kbpsSize(mp3Kbps(v), x);
    case "flac":
      return (raw(x) * FLAC_P[Math.min(8, Math.max(0, num(v.level, 5)))]) / 100;
    case "alac":
      return alacSize(v, x);
    case "wv":
      return wvSize(v, x);
    case "ape":
      return apeSize(v, x);
    case "tak":
      return takSize(v, x);
  }
}
