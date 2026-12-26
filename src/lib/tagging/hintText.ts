/* คำบนจอของ AI ในหน้าติดแท็ก (BUGS ข้อ 1231) · ฟังก์ชันล้วน */
import type { HintJob, HintModelId, HintSet, HintStep } from "../api";
import { leftText } from "../encode/startAt";

export const MODEL_NAME: Record<HintModelId, { name: string; does: string }> = {
  joytag: { name: "JoyTag", does: "ดูภาพแล้วบอกท่า" },
  whisper: { name: "whisper.cpp", does: "ตัวฟังที่ใช้การ์ดจอ NVIDIA" },
  "whisper-cpu": { name: "whisper.cpp", does: "ตัวฟังที่ใช้ CPU" },
  anime: { name: "anime-whisper", does: "ฟังบทพูดภาษาญี่ปุ่น" },
  kotoba: { name: "kotoba-whisper", does: "ฟังซ้ำอีกโมเดล" },
  sounds: { name: "AST", does: "แยกชนิดเสียง" },
};
/** แบบนี้ทำอะไรบ้าง */
export function setText({ look, hear, sounds }: HintSet): string {
  const parts = [
    look && `ดูภาพทุก ${look} วินาที`,
    hear === "one" && "ฟังคำพูด",
    hear === "two" && "ฟังคำพูดด้วยสองโมเดล",
    sounds && "แยกชนิดเสียง",
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : "ยังไม่ได้เลือกว่าให้ทำอะไร";
}
const STEP: Record<HintStep, string> = { look: "กำลังดูภาพ", hear: "กำลังฟังคำพูด", sounds: "กำลังแยกชนิดเสียง" };
/** nth ลำดับในคิว เริ่มที่ 1 */
export function jobText({ state, step, share, left, why }: HintJob, nth: number, running: boolean): string {
  if (state === "failed") return why ?? "ทำไม่สำเร็จ";
  if (state === "done") return "ดูเสร็จแล้ว";
  if (state === "wait") return share > 0 ? `ค้างไว้ที่ ${Math.floor(share * 100)}%` : `รอคิวที่ ${nth}`;
  const at = `${Math.floor(share * 100)}%`;
  if (!running) return `พักไว้ที่ ${at}`;
  return `${step ? STEP[step] : "กำลังเตรียมไฟล์"} ${at}${left === null ? "" : ` เหลือราว ${leftText(left * 1000)}`}`;
}
