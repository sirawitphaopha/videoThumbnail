/* ขนาดการ์ดกับของที่จำไว้นอกตัวดูซับรูป (แยกจาก ImageView.tsx BUGS ข้อ 729.2) */
import type { SubImg } from "../../lib/api";
import { PER } from "./svShared";

// การ์ดภาพซับสูง 116 จุด (กรอบภาพ 74 ระยะใน 16 เวลา 18 ช่องไฟ 6 เส้นขอบ 2) ช่องห่าง 10 · ใช้คิดจำนวนแถวที่พอดีกรอบก่อนวาดการ์ดจริง
export const SIMG_H = 116,
  SIMG_GAP = 10,
  SIMG_COLS = 3;

/* ของที่จำไว้นอกตัวดู ตัวดูถูกถอดทิ้งทุกครั้งที่สลับไปหน้า OCR แล้วสร้างใหม่ตอนกลับมา (BUGS ข้อ 346.1 พี่กันสั่ง "เราต้องการความละเอียด")
   ② จำนวนภาพต่อหน้ากับความสูงกรอบภาพที่วัดได้ล่าสุด · เดิมเริ่ม 40 ภาพทุกครั้ง ขอภาพสองรอบแล้วตารางกระโดดเมื่อวัดกรอบได้
   ④ ภาพแรกของหน้าที่ดูอยู่กับภาพที่ขยายอยู่ ต่อไฟล์และแทร็ก · เดิมกลับมาแล้วไปหน้าแรก ภาพที่ขยายหาย
   ⑤ ภาพจากหนังที่ใช้เป็นพื้นหลังของภาพเต็ม · เดิมจำในตัวดู หายทุกครั้ง ffmpeg ถอดใหม่ */
export const lastFit = { per: PER, picH: 74 };
const VIEW_KEEP = 24;
export const viewKeep = new Map<string, { first: number; big: SubImg | null }>();
export const keepView = (k: string, v: { first: number; big: SubImg | null }) => {
  viewKeep.delete(k);
  viewKeep.set(k, v);
  while (viewKeep.size > VIEW_KEEP) {
    const o = viewKeep.keys().next().value;
    if (o === undefined) break;
    viewKeep.delete(o);
  }
};
const FRAME_KEEP = 120;
export const frameKeep = new Map<string, string>();
export const keepFrame = (k: string, src: string) => {
  frameKeep.delete(k);
  frameKeep.set(k, src);
  while (frameKeep.size > FRAME_KEEP) {
    const o = frameKeep.keys().next().value;
    if (o === undefined) break;
    frameKeep.delete(o);
  }
};
// ทางลัดให้ตัวตรวจ เฉพาะรุ่นทดสอบ (scripts/check-sub-ocr-switch.mjs)
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __simgKeep: () => ({ fit: { ...lastFit }, views: viewKeep.size, frames: frameKeep.size }),
  });
