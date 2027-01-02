/* ชื่อภาษาไทยของโมเดล PP-OCRv5 กับชุดภาษา Tesseract (แยกจาก OcrDialogs.tsx BUGS ข้อ 1194) */
import type { OcrTessLang, TessEdition } from "../../../lib/api";

/* ---------- ตัวอ่านและชุดภาษา ---------- */
/** ชื่อภาษาไทยของโมเดล PP-OCRv5 (ชื่อโฟลเดอร์) กับชุดภาษา Tesseract ที่ใช้บ่อย · ที่เหลือใช้ชื่ออังกฤษจากรายการของ Subtitle Edit */
export const V5_TH: Record<string, string> = {
  th: "ไทย",
  en: "อังกฤษ",
  latin: "อักษรละติน",
  korean: "เกาหลี",
  cyrillic: "ซีริลลิก",
  arabic: "อาหรับ",
  devanagari: "เทวนาครี",
  el: "กรีก",
  eslav: "สลาฟตะวันออก",
  ta: "ทมิฬ",
  te: "เตลูกู",
};
const TESS_TH: Record<string, string> = {
  eng: "อังกฤษ",
  tha: "ไทย",
  jpn: "ญี่ปุ่น",
  jpn_vert: "ญี่ปุ่นแนวตั้ง",
  chi_sim: "จีนตัวย่อ",
  chi_tra: "จีนตัวเต็ม",
  chi_sim_vert: "จีนตัวย่อแนวตั้ง",
  chi_tra_vert: "จีนตัวเต็มแนวตั้ง",
  kor: "เกาหลี",
  kor_vert: "เกาหลีแนวตั้ง",
  fra: "ฝรั่งเศส",
  deu: "เยอรมัน",
  spa: "สเปน",
  ita: "อิตาลี",
  por: "โปรตุเกส",
  rus: "รัสเซีย",
  vie: "เวียดนาม",
  lao: "ลาว",
  khm: "เขมร",
  mya: "พม่า",
  ind: "อินโดนีเซีย",
  msa: "มลายู",
  ara: "อาหรับ",
  hin: "ฮินดี",
};
export const tessName = (l: Pick<OcrTessLang, "code" | "name">) => TESS_TH[l.code] ?? l.name;

/** ชื่อรุ่นของชุดภาษา Tesseract · row ในแถวที่มีแล้ว pick ในช่องเลือก (BUGS ข้อ 1528) */
export const EDITIONS: Record<TessEdition, { row: string; pick: string }> = {
  best: { row: "รุ่น best", pick: "best แม่นที่สุด" },
  standard: { row: "รุ่นมาตรฐาน", pick: "มาตรฐาน" },
  fast: { row: "รุ่น fast", pick: "fast เล็กและเร็ว" },
};
