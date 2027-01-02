/* หน้าแก้ซับ ส่วนประกอบของตัวแก้ซับ · ชื่อไฟล์ ชนิดไฟล์ ช่วงเผื่อเล่นเสียง ชุดอักขระ ข้อความของที่หายตอนเปลี่ยนชนิด คำอธิบายรหัสอักขระ ชนิดสถานะบันทึก props
   แยกจาก SubEditor.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 7.2) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { type SubDoc, type SubLost } from "../../lib/api";
import type { AvTrack } from "../../lib/avJob";
import { tip } from "../../lib/tips";

export const nameOf = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const dirOf = (p: string) => p.replace(/[\\/][^\\/]*$/, "");
export const extOf = (p: string) => (p.match(/\.([^.\\/]+)$/)?.[1] ?? "").toLowerCase();
export const KIND_EXT: Record<SubDoc["kind"], string> = { ass: "ass", ssa: "ssa", srt: "srt", vtt: "vtt" };
/** เผื่อหน้า เผื่อท้าย ms (Audio/Lead/IN OUT ของ Aegisub) */
export const LEAD_IN = 100,
  LEAD_OUT = 350;
export const CHARSETS = [
  "UTF-8",
  "TIS-620",
  "Windows-1252",
  "UTF-16LE",
  "UTF-16BE",
  "Shift_JIS",
  "EUC-JP",
  "GBK",
  "gb18030",
  "Big5",
  "EUC-KR",
] as const;
/** ภาษาของรหัสที่ชื่อไม่บอก */
const CHARSET_OF: Record<string, string> = {
  "TIS-620": "ไทย",
  "Windows-1252": "ยุโรป",
  Shift_JIS: "ญี่ปุ่น",
  "EUC-JP": "ญี่ปุ่น",
  GBK: "จีนตัวย่อ",
  gb18030: "จีนตัวย่อ",
  Big5: "จีนตัวเต็ม",
  "EUC-KR": "เกาหลี",
};
export const charsetLabel = (c: string) => (CHARSET_OF[c] ? `${c} ${CHARSET_OF[c]}` : c);
/** รายการให้เลือก · รหัสที่โปรแกรมเดาได้แต่ไม่อยู่ในรายการ ต่อท้ายให้ ช่องเลือกจะได้ไม่ว่าง (BUGS ข้อ 1509) */
export const charsetsFor = (now: string): string[] =>
  CHARSETS.some((c) => c === now) ? [...CHARSETS] : [...CHARSETS, now];
/** สิ่งที่หายตอนบันทึกเป็น SRT เป็นประโยค (subdoc.rs to_srt ส่งคีย์มา) */
export const LOST: Record<string, string> = {
  comment: "บรรทัดความคิดเห็น",
  actor: "ชื่อตัวละคร",
  layer: "ลำดับชั้น (เลเยอร์)",
  style: "สไตล์ของแต่ละบรรทัด ซับ SRT ทุกบรรทัดใช้หน้าตาตั้งต้นของโปรแกรมเล่น",
  effect: "เอฟเฟกต์",
  margin: "ระยะขอบของแต่ละบรรทัด",
  tags: "แท็กฟอนต์ ขนาด สี ตำแหน่ง และแท็กอื่นที่ไม่ใช่ตัวหนา ตัวเอียง ขีดเส้นใต้ ขีดฆ่า",
  fonts: "ฟอนต์หรือรูปที่ฝังไว้ในไฟล์ ASS",
  empty: "บรรทัดที่เป็นรูปวาดหรือไม่มีข้อความ ไม่ใส่ในไฟล์ใหม่",
  settings: "ค่าตั้งตำแหน่งของ VTT",
  vtttags: "คำอ่านกำกับ เวลาคาราโอเกะ และหน้าตาที่ไฟล์ VTT ตั้งเอง",
};
export const ENC_TIP = tip("editorParts.ENC_TIP");

export type Save = { s: "idle" } | { s: "saving" } | { s: "done"; note: string | null } | { s: "failed"; err: string };
export type Ask =
  | { k: "changed" }
  | { k: "inexact" }
  | { k: "saveas"; to: SubDoc["kind"]; lost: SubLost[] | null; path: string }
  | { k: "exists"; path: string; to: SubDoc["kind"] };

export type SubEditorProps = {
  track: AvTrack;
  /** ชื่อที่แสดงและใช้ตั้งชื่อฉบับบันทึกอัตโนมัติ */
  label: string;
  /** ไฟล์หนังที่ซับนี้อยู่ข้างใน (ซับในหนัง) */
  moviePath: string;
  /** หนังที่ใช้ดูภาพกับฟังเสียง · ว่าง = ยังไม่มีวิดีโอ */
  video: string;
  refStream: number | null;
  refIdx: number | null;
  fps: number | null;
  /** ขนาดภาพของหนัง ใช้เป็นขนาดภาพของซับตอนเปลี่ยน SRT เป็น ASS */
  playRes: [number, number] | null;
  tab: "aeg" | "long" | "pad";
  onAddMovie?: () => void;
  /** ใส่ซับกลับเข้าหนังแล้วไฟล์หนังได้ชื่อใหม่ (หนัง MP4 กับซับ ASS ได้ไฟล์ .mkv) หน้าซับไตเติลชี้ไฟล์ใหม่ (ผู้ช่วยตรวจทาน F9) */
  onMovieMoved?: (from: string, to: string) => void;
  /** ปุ่มตั้งค่าในแถบปุ่มย่อ พาไปหน้าตั้งค่าหัวข้อเสียงและซับ (app/options ของ Aegisub · BUGS ข้อ 113) */
  onSettings?: () => void;
};
