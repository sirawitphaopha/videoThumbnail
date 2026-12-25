/* หน้า OCR คำอธิบาย ⓘ เหตุที่ตัวชี้จุดสงสัยฟ้อง ภาษา ตัวตั้งค่า ตัวจัดรูปเวลา
   แยกจาก OcrPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 7.1) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import type { Tip } from "../../lib/codecAdv";
import { type OcrCfg, type OcrReason } from "../../lib/api";
import { getOcrJob, setOcrCfg } from "../../lib/ocrJob";
import { tip } from "../../lib/tips";

/* ---------- คำอธิบาย ⓘ (ข้อความเดียวกับมอคอัปที่พี่กันดูแล้ว ตัวเลขจากผลเทสจริง) ---------- */
export const ENGINE_TIP: Tip = tip("tips.ENGINE_TIP");
export const SIZE_TIP: Tip = tip("tips.SIZE_TIP");
export const CHECK_TIP: Tip = tip("tips.CHECK_TIP");
export const FLAG_TIP: Tip = tip("tips.FLAG_TIP");
export const POS_TIP: Tip = tip("tips.POS_TIP");
export const BINERR_TIP: Tip = tip("tips.BINERR_TIP");
export const FORCED_TIP: Tip = tip("tips.FORCED_TIP");
export const SPACE_TIP: Tip = tip("tips.SPACE_TIP");
export const LINES_TIP: Tip = tip("tips.LINES_TIP");

export const REASON_NAME: Record<OcrReason["kind"], string> = {
  disagree: "ตัวช่วยอ่านไม่ตรง",
  unknown: "คำที่ไม่รู้จัก",
  nameVariant: "ชื่อเขียนสองแบบ",
  lowConf: "ตัวอ่านไม่มั่นใจ",
  unreadable: "มีตัวที่อ่านไม่ออก",
  empty: "ไม่มีข้อความ",
};
const REASON_CLS: Record<OcrReason["kind"], string> = {
  disagree: "",
  unknown: " f-word",
  nameVariant: " f-name",
  lowConf: "",
  unreadable: " f-word",
  empty: "",
};
export const kinds = (rs: OcrReason[]) => [...new Set(rs.map((r) => r.kind))];
export const TEACH_OFF = "สอนได้เฉพาะตัวสอนเอง เลือก nOCR Binary OCR หรือตัวสอนเองของ Medikammer ก่อน";
/** รายละเอียดของเหตุ คำไหนไม่รู้จัก ชื่อไหนเขียนสองแบบ ความมั่นใจเท่าไหร่ */
export function whyText(rs: OcrReason[]): string {
  const out: string[] = [];
  for (const r of rs) {
    if (r.kind === "unknown") out.push(`ไม่รู้จัก ${r.words.join(" ")}`);
    else if (r.kind === "nameVariant") out.push(`${r.word} คล้าย ${r.other} ที่เจอ ${r.count} ครั้ง`);
    else if (r.kind === "lowConf") out.push(`ความมั่นใจ ${Math.round(r.conf * 100)}%`);
  }
  return out.join(" และ ");
}
export const FlagChips = ({ rs }: { rs: OcrReason[] }) => (
  <>
    {kinds(rs).map((k) => (
      <span key={k} className={"ocr-flag" + REASON_CLS[k]}>
        {REASON_NAME[k]}
      </span>
    ))}
  </>
);

/* ---------- ภาษา ---------- */
export const PADDLE_LANGS: { value: string; label: string; fix: [string, string] }[] = [
  { value: "", label: "อังกฤษ ญี่ปุ่น จีน", fix: ["eng", "en_US"] },
  { value: "th", label: "ไทย", fix: ["tha", "th_TH"] },
  { value: "ko", label: "เกาหลี", fix: ["kor", ""] },
  { value: "latin", label: "ภาษาอักษรละตินอื่น", fix: ["", ""] },
  { value: "ru", label: "รัสเซีย", fix: ["rus", ""] },
  { value: "uk", label: "ยูเครน", fix: ["ukr", ""] },
  { value: "ar", label: "อาหรับ", fix: ["ara", ""] },
  { value: "hi", label: "ฮินดี", fix: ["hin", ""] },
  { value: "el", label: "กรีก", fix: ["ell", ""] },
  { value: "ta", label: "ทมิฬ", fix: ["tam", ""] },
  { value: "te", label: "เตลูกู", fix: ["tel", ""] },
];
/** ภาษาของตัวแก้คำกับพจนานุกรมตามตัวอ่านและภาษาที่เลือก · พจนานุกรมที่แนบมามีอังกฤษ ไทยยังไม่ตรวจคำ (㉘) */
export function fixLangOf(c: OcrCfg): [string, string] {
  if (c.engine === "paddle") return PADDLE_LANGS.find((l) => l.value === c.paddle.lang)?.fix ?? ["eng", "en_US"];
  // ภาษาไทยใช้พจนานุกรม th_TH ที่แนบมา (BUGS ข้อ 242.4 เดิมเป็นค่าว่าง)
  if (c.engine === "tesseract") {
    const l = c.tess.lang.split("+")[0];
    return [l, l === "eng" ? "en_US" : l === "tha" ? "th_TH" : ""];
  }
  if (c.engine === "own") return ["tha", "th_TH"];
  return ["eng", "en_US"];
}
export function setCfg(patch: Partial<OcrCfg>) {
  const next = { ...getOcrJob().cfg, ...patch };
  const [lang3, dict] = fixLangOf(next);
  setOcrCfg({ ...patch, lang3, dict });
}

/* ---------- เวลา ---------- */
export const ts = (t: number) => {
  const m = Math.floor(t / 60),
    s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
};
export const dur = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
