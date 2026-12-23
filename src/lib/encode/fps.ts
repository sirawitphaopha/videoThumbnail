/* เฟรมเรตของหน้า encode ข้อความกับเฟรมเรตของไฟล์ใหม่ (BUGS ข้อ 1069 1074) */
import type { PictureFilters, SourceVideo } from "../api";

export const fpsText = (fps: number) => `${+fps.toFixed(3)} fps`;

/** 24000/1001 เป็นจำนวนเฟรมต่อวินาที ค่าที่ใช้ไม่ได้คืน 0 */
export function rateOf(value: string): number {
  const [a = NaN, b = 1] = value.split("/").map(Number);
  const r = a / b;
  return Number.isFinite(r) && r > 0 ? r : 0;
}
export const rateText = (value: string) => fpsText(rateOf(value));

/** เฟรมเรตที่เลือกได้ เลขแบบ NTSC เป็นเศษส่วนให้เวลาตรงทั้งเรื่อง */
export const RATES = [
  "10",
  "12",
  "15",
  "24000/1001",
  "24",
  "25",
  "30000/1001",
  "30",
  "48",
  "50",
  "60000/1001",
  "60",
  "120000/1001",
  "120",
];
/** ตัวเลือกที่ใกล้ที่สุด ใช้เป็นค่าแรกตอนเปิด */
export const nearestRate = (fps: number) =>
  RATES.reduce((a, b) => (Math.abs(rateOf(b) - fps) < Math.abs(rateOf(a) - fps) ? b : a));

/** เฟรมเรตของไฟล์ใหม่ · คืนฟิล์มเหลือสี่ในห้า แก้สลับเส้นแบบสองเท่าได้สองเท่า */
export function outFps({ scan, double, fps }: PictureFilters, v: Pick<SourceVideo, "fps">): number {
  const own = v.fps * (scan === "ivtc" || scan === "ivtcAnime" ? 0.8 : scan === "deint" && double ? 2 : 1),
    want = rateOf(fps.value);
  if (!fps.mode || !want) return own;
  return fps.mode === "cap" ? Math.min(own, want) : want;
}
