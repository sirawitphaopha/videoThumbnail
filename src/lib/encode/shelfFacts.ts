/* ไฟล์ก่อนกับหลังแปลงเทียบทีละบรรทัด (BUGS ข้อ 1105) · ฟังก์ชันล้วน ไม่รู้จักหน้าจอ
   รายการที่แปลงก่อนมีชั้นนี้แล้วไฟล์ไม่อยู่ Rust ไม่รู้บางค่า ส่งมาเป็น 0 หรือว่าง ขึ้นขีดแบบช่องที่ไม่มีค่าอื่น ๆ */
import type { EncodedFacts } from "../api";
import { fmtSize } from "../format";
import { ftName } from "../ftypes";
import { NONE, hdrText } from "./describe";
import { fpsText } from "./fps";

export type FactField = "container" | "codec" | "frame" | "bits" | "hdr" | "fps" | "kbps" | "audio" | "size";
export type FactRow = { field: FactField; name: string; old: string; now: string };

const SAY: [FactField, string, (f: EncodedFacts) => string][] = [
  ["container", "กล่องไฟล์", (f) => f.container],
  ["codec", "ภาพ", (f) => f.codec && ftName("video", f.codec)],
  ["frame", "ขนาดภาพ", (f) => (f.width ? `${f.width} × ${f.height}` : "")],
  ["bits", "บิต", (f) => (f.bits ? `${f.bits} บิต` : "")],
  // hdr ว่างแปลได้สองอย่าง ไม่ใช่ HDR หรืออ่านไฟล์ไม่ได้ ขนาดภาพบอกได้ว่าอ่านไฟล์มาแล้ว
  ["hdr", "ช่วงสี", (f) => hdrText(f.hdr) || (f.width ? "SDR" : "")],
  ["fps", "เฟรมเรต", (f) => (f.fps ? fpsText(f.fps) : "")],
  ["kbps", "บิตเรต", (f) => (f.kbps ? `${f.kbps.toLocaleString("en-US")} kbps` : "")],
  // เลขกับหน่วยอยู่บรรทัดเดียวกัน ช่องแคบแล้วตัดที่ชื่อชนิดเสียง
  ["audio", "เสียง", (f) => f.audio.replace(/(\d) (ch|แทร็ก)/g, "$1\u00a0$2")],
  ["size", "ขนาดไฟล์", (f) => (f.size ? fmtSize(f.size) : "")],
];
/** ชื่อบรรทัดมีตั้งแต่ก่อนได้คำตอบ โครงจางจึงสูงเท่าของจริง */
export const FACT_NAMES = SAY.map(([field, name]) => ({ field, name }));

export const factRows = (before: EncodedFacts, after: EncodedFacts): FactRow[] =>
  SAY.map(([field, name, say]) => ({ field, name, old: say(before) || NONE, now: say(after) || NONE }));
