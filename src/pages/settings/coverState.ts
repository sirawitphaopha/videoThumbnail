/* สถานะของปกหนึ่งเรื่อง จับคู่แล้วหรือรอจับคู่ · กติกาเดียวใช้ทั้งหน้าต่างดึงข้อมูล ปุ่มดึงปกใหม่ และหน้าตรวจทานปก (BUGS ข้อ 761) */
import { chosenPath, thumbUrl, type CoverRec, type JacketKind } from "../../lib/api";

/** เครตเห็นว่ารูปนี้เป็นแบบไหน (BUGS ข้อ 787.1) */
export const KIND_LABEL: Record<JacketKind, string> = {
  spine: "ปกมีสัน",
  noSpine: "ปกไม่มีสัน",
  portrait: "ปกตั้ง",
  notCover: "รูปปกติ",
};

/** ที่อยู่รูปปกสำหรับหน้าจอ ต่อเวลาที่ดึงไว้ท้าย · ดึงใหม่แล้วไฟล์ชื่อเดิมถูกทับ หน้าจอต้องเปิดรูปใหม่ ไม่ใช้รูปเก่าที่จำไว้ (BUGS ข้อ 768) */
export function coverUrl(path: string | null | undefined, at: number): string | null {
  const u = thumbUrl(path ?? null);
  return u?.startsWith("http") && at ? `${u}?v=${at}` : u;
}

/** ปกเดิมของหนังในเครื่องเป็นคนละรูป ต้องให้คนเลือกว่าจะเก็บอันไหน */
export const differs = (r: CoverRec): boolean => !!r.existing && r.existing.verdict !== "same";

/** มีปกพร้อมใช้ และไม่ชนกับปกเดิม */
const ready = (r: CoverRec): boolean => !r.nowPrinting && !!chosenPath(r) && !differs(r);

/** จับคู่ให้เองได้ ไม่ทับปกที่คนจับคู่ไว้เอง ระบบมั่นใจเรื่องครอป หรือคนยืนยันกรอบไว้แล้ว (พี่กัน "ถ้ามั่นใจ มันจะครอปเเล้วจับคู่เลย เเต่ถ้าไม่มั่นใจมันจะไม่จับคู่") */
export const canPair = (r: CoverRec): boolean => ready(r) && !r.askOver && (r.confident || r.confirmed);

/** รอคนจับคู่ · เรื่องที่คนเลือกเก็บปกเดิมไว้แล้วไม่นับ */
export const waiting = (r: CoverRec): boolean => !r.linked && !r.kept && !(r.confirmed && differs(r));

/** ระบบไม่ครอปให้ เพราะปกไม่มีสันหรือเป็นรูปปกติ และคนยังไม่ได้ครอปเอง (BUGS ข้อ 785.1) */
export const uncropped = (r: CoverRec): boolean => !r.confirmed && ["noSpine", "notCover", "square"].includes(r.method);

/** รอเพราะอะไร ขึ้นเป็นป้ายเตือน · จับคู่แล้วหรือจับคู่ให้เองได้ คืนว่าง */
export function waitWhy(r: CoverRec): string {
  if (r.linked || canPair(r)) return "";
  if (r.nowPrinting || !chosenPath(r)) return "ยังไม่มีปก";
  if (r.askOver) return r.kept ? "เก็บปกที่จับคู่เองไว้" : "จับคู่เองไว้แล้ว รอเลือกว่าจะทับไหม";
  if (differs(r)) return "รอจับคู่เอง ปกเดิมเป็นคนละรูป";
  return uncropped(r) ? "ไม่มีสัน รอครอปเอง" : "ไม่มั่นใจเรื่องครอป รอจับคู่เอง";
}

/** ดึงใหม่แล้วจับคู่ต่อให้เองไหม · เรื่องที่เคยจับคู่แล้วและกรอบแทบไม่ขยับ จับคู่ต่อแม้ระบบไม่มั่นใจ ปกบนชั้นไม่หาย
    ต้องมีสันเท่านั้น รูปปกติกับปกไม่มีสันใช้ทั้งรูปเหมือนกันทุกครั้ง กรอบไม่ขยับไม่ได้แปลว่าครอปถูก (BUGS ข้อ 793) */
export const pairAgain = (old: CoverRec, now: CoverRec): boolean =>
  canPair(now) ||
  (old.linked && ready(now) && !now.askOver && now.method === "spine" && Math.abs(now.x - old.x) <= 0.01);
